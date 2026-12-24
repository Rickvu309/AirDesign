import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "yaml"
import { outsideTheDiff } from "../fresh-run/fresh-run.mjs"
import { shelveFonts } from "../pdf/font-shelf.mjs"
import { notFetchedLine, unfetchedTools } from "../shared/failed-tests.mjs"
import { same } from "../shared/same.mjs"
import { failuresOf } from "../where/remote.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const read = (file) => parse(fs.readFileSync(path.join(root, file), "utf8"))

const check = read(".github/workflows/ci.yml").jobs.check.steps
const lintCache = check.findIndex((step) => step.with?.path === "node_modules/.cache/actionlint")
same(
  "the source job keeps actionlint in the runner cache under a key that names the system, the architecture and the pinned script, before pnpm check runs it",
  [
    lintCache !== -1 && lintCache < check.findIndex((step) => step.id === "part"),
    check[lintCache]?.with?.key,
    /matrix\.part == 'source' && !matrix\.shard/.test(check[lintCache]?.if ?? ""),
  ],
  [true, "actionlint-${{ runner.os }}-${{ runner.arch }}-${{ hashFiles('tooling/ci/actionlint.mjs') }}", true],
)

const playwright = read(".github/actions/playwright/action.yml").runs.steps
const shelfCache = playwright.findIndex((step) => step.with?.path === "~/.cache/airdesign/fonts")
const shelving = playwright.findIndex((step) => /shelveEveryTestFont\(\)/.test(step.run ?? ""))
same(
  "every job that runs browser specs, journeys or API tests shelves its fonts in setup, after the shelf cache and with no condition, so no test waits on a font host",
  [shelfCache !== -1, shelving > shelfCache, playwright[shelving]?.if],
  [true, true, undefined],
)
same(
  "a shelf cache with a new key starts from the nearest earlier shelf, so a changed font list does not send every job to the font host at once",
  playwright[shelfCache]?.with["restore-keys"].trim().split("\n"),
  [
    "font-shelf-${{ runner.os }}-${{ runner.arch }}-${{ hashFiles('packages/fonts/src/catalog.json', 'tooling/pdf/font-shelf.mjs') }}",
    "font-shelf-${{ runner.os }}-${{ runner.arch }}-",
  ],
)

const shelveInter = async (answers) => {
  const waits = []
  const fonts = {
    family: async () => {
      const answer = answers.shift()
      if (answer instanceof Error) throw answer
      return answer
    },
  }
  const error = await shelveFonts(fonts, ["Inter"], async (wait) => waits.push(wait)).then(
    () => undefined,
    (thrown) => thrown.message,
  )
  return { error, waits }
}
const refused = () => new Error("font download")
same(
  "a font download that fails is tried again after a wait, the fourth failure stops the job, and a family nobody knows stops it at once",
  await Promise.all([
    shelveInter([refused(), refused(), { ok: true }]),
    shelveInter([refused(), refused(), refused(), refused(), { ok: true }]),
    shelveInter([{ ok: false, refusal: "unknown" }, { ok: true }]),
  ]),
  [
    { error: undefined, waits: [2_000, 8_000] },
    { error: "could not shelve the font Inter: Error: font download", waits: [2_000, 8_000, 20_000] },
    { error: "could not shelve the font Inter: unknown", waits: [] },
  ],
)

const line = notFetchedLine({
  tool: "actionlint",
  version: "1.7.12",
  why: "HTTP 504",
  script: "tooling/ci/actionlint.mjs",
})
const fetchLog = [
  `2026-12-10T22:42:01.0000000Z ${line}`,
  "2026-12-10T22:42:01.1000000Z fail actionlint 0.8s",
  "2026-12-10T22:44:01.0000000Z failed: actionlint",
].join("\n")
const lintLog = [
  '.github/workflows/ci.yml:12:9: property "shard" is not defined [expression]',
  "fail actionlint 0.8s",
  "failed: actionlint",
].join("\n")
const job = (log) => [{ name: "check (source)", log }]

same(
  "a tool that could not be fetched is named as such, with the script that fetches it",
  unfetchedTools(fetchLog).map(({ file, name }) => ({ file, name })),
  [{ file: "tooling/ci/actionlint.mjs", name: "fetch actionlint 1.7.12" }],
)
same(
  "only the fetching script's own line at the start of a log line names a tool, never a line a test could print about another script",
  [
    "unit-tests 1 could not be fetched (x) by README.md: this is not a verdict on the change.",
    "actionlint 1.7.12 could not be fetched (x) by README.md: this is not a verdict on the change.",
    `  ${line}`,
  ].map((text) => unfetchedTools(text).length),
  [0, 0, 0],
)
same(
  "a tool that could not be fetched is not a reason for a fresh run, and a real workflow lint failure stays the change's",
  [fetchLog, lintLog].map((log) => outsideTheDiff({ jobs: job(log), files: ["apps/web/src/main.tsx"] }).outside),
  [false, false],
)
same(
  "pnpm where names the unfetched tool and its script, not a lint verdict",
  failuresOf(job(fetchLog)).map(({ file, error }) => ({ file, error })),
  [{ file: "tooling/ci/actionlint.mjs", error: line }],
)

const telemetryOff = "ASTRO_TELEMETRY_DISABLED"
const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean)
const scriptsRunningAstro = tracked
  .filter((file) => file.endsWith("package.json"))
  .flatMap((file) =>
    Object.entries(JSON.parse(fs.readFileSync(path.join(root, file), "utf8")).scripts ?? {}).flatMap(([name, line]) =>
      line
        .split("&&")
        .map((command) => command.trim())
        .filter((command) => /(^|\s)astro\s/.test(command))
        .map((command) => ({ where: `${file} ${name}`, off: command.startsWith(`${telemetryOff}=1 `) })),
    ),
  )
const filesRunningAstro = tracked
  .filter((file) => /\.(mjs|ts)$|Dockerfile$/.test(file))
  .filter((file) => {
    const text = fs.readFileSync(path.join(root, file), "utf8")
    return /"exec",\s*"astro"|exec astro /.test(text)
  })
  .map((file) => ({ where: file, off: fs.readFileSync(path.join(root, file), "utf8").includes(`${telemetryOff}`) }))
same(
  "every astro command the repo runs (scripts, tests, journeys and the self-host image) turns Astro's telemetry off, so no build reaches telemetry.astro.build, the one outside host a test reached with outside connections refused",
  [...scriptsRunningAstro, ...filesRunningAstro].filter(({ off }) => !off).map(({ where }) => where),
  [],
)
same(
  "the scan finds the astro commands it holds",
  [scriptsRunningAstro.length >= 4, filesRunningAstro.length >= 4],
  [true, true],
)
