import { contents, githubText, printable, rawFlags, readReasons, verdict } from "./bar.mjs"
import { same } from "../../scripts/same.mjs"

const metrics = JSON.stringify({ "ci-duration": { limit: 40 } })

const judged = (listed, sides = {}) => {
  const read = []
  const text = (sha, file) => {
    if (file === "metrics.json") return metrics
    read.push(`${sha}:${file}`)
    return sides[`${sha}:${file}`]
  }
  const result = verdict({ reasons: readReasons({ text, fork: "fork", head: "head", listed }) })
  return { read, lowers: result.lowers, lines: result.lines }
}

same(
  "a pure move of product code is not read and lowers nothing",
  judged([
    {
      name: "packages/taste/src/tree/ramps.ts",
      before: "packages/taste/src/ramps.ts",
      status: "renamed",
      patch: null,
    },
  ]),
  { read: [], lowers: false, lines: ["Nothing here touches the bar."] },
)

same(
  "a file outside the gold folder is not read for gold",
  judged([{ name: "packages/taste/src/ramps.ts", status: "modified", patch: "@@ -1 +1 @@\n-a\n+b" }]).read,
  [],
)

const gold = (findings) =>
  JSON.stringify({ skiair: "gold 1", unit: "block/kpi", looks: { dark: { data: "a", by: "no judge", findings } } })
const movedGold = {
  name: "packages/taste/gold/block/kpi.gold.json",
  before: "packages/taste/gold/kpi.gold.json",
  status: "renamed",
  patch: null,
}

same(
  "a moved gold file is still read on both sides and refused when it gains a finding with no reason",
  judged([movedGold], {
    "fork:packages/taste/gold/kpi.gold.json": gold([]),
    "head:packages/taste/gold/block/kpi.gold.json": gold([{ code: "overflow", message: "m" }]),
  }),
  {
    read: ["fork:packages/taste/gold/kpi.gold.json", "head:packages/taste/gold/block/kpi.gold.json"],
    lowers: true,
    lines: [
      'Refused: block/kpi gains findings in 1 looks with no reason in its gold. dark: overflow. If the findings are intended, run pnpm skiair:accept block/kpi --by "<why they are intended>" and commit the gold; otherwise fix the drawing.',
    ],
  },
)

same(
  "a move with one changed line is judged from its patch",
  judged([
    {
      name: "tooling/limits/wait.mjs",
      before: "scripts/wait.mjs",
      status: "renamed",
      patch: "@@ -1 +1 @@\n-const timeoutSeconds = 5\n+const timeoutSeconds = 9",
    },
  ]),
  {
    read: [],
    lowers: true,
    lines: [
      "Lowers the bar: In tooling/limits/wait.mjs, const timeoutSeconds = 5 became const timeoutSeconds = 9.",
      "Listed for the owner: tooling/limits/wait.mjs decides what ci checks.",
      "Listed for the owner: scripts/wait.mjs decides what ci checks.",
    ],
  },
)

const workflow = (jobs) =>
  `on: pull_request\njobs:\n${jobs.map((job) => `  ${job}:\n    runs-on: ubuntu-latest\n`).join("")}`
const movedWorkflow = { name: ".github/workflows/checks.yml", before: ".github/workflows/ci.yml", status: "renamed" }

same(
  "a pure move of a workflow is read, listed under both names and lowers nothing",
  judged([{ ...movedWorkflow, patch: null }], {
    "fork:.github/workflows/ci.yml": workflow(["unit", "browser"]),
    "head:.github/workflows/checks.yml": workflow(["unit", "browser"]),
  }),
  {
    read: ["fork:.github/workflows/ci.yml", "head:.github/workflows/checks.yml"],
    lowers: false,
    lines: [
      "Listed for the owner: .github/workflows/checks.yml decides what ci checks.",
      "Listed for the owner: .github/workflows/ci.yml decides what ci checks.",
    ],
  },
)

same(
  "a moved workflow that drops a job asks for a countersign",
  judged([{ ...movedWorkflow, patch: "@@ -5,2 +4,0 @@\n-  browser:\n-    runs-on: ubuntu-latest" }], {
    "fork:.github/workflows/ci.yml": workflow(["unit", "browser"]),
    "head:.github/workflows/checks.yml": workflow(["unit"]),
  }).lines[0],
  "Lowers the bar: The job browser in .github/workflows/checks.yml was removed.",
)

const threshold = "export const timeoutSeconds = 5\n"

same(
  "a pure move of a threshold into a judge folder is read and judged as unchanged",
  judged([{ name: "scripts/wait.mjs", before: "apps/web/src/wait.ts", status: "renamed", patch: null }], {
    "fork:apps/web/src/wait.ts": threshold,
    "head:scripts/wait.mjs": threshold,
  }),
  {
    read: ["fork:apps/web/src/wait.ts", "head:scripts/wait.mjs"],
    lowers: false,
    lines: ["Listed for the owner: scripts/wait.mjs decides what ci checks."],
  },
)

same(
  "a pure move of a test file with no patch is read, since a binary change also comes with no patch",
  judged(
    [
      {
        name: "packages/taste/src/tree/a.test.ts",
        before: "packages/taste/src/a.test.ts",
        status: "renamed",
        patch: null,
      },
    ],
    {
      "fork:packages/taste/src/a.test.ts": 'it("a", () => {})\n',
      "head:packages/taste/src/tree/a.test.ts": 'it.skip("a", () => {})\n',
    },
  ),
  {
    read: ["fork:packages/taste/src/a.test.ts", "head:packages/taste/src/tree/a.test.ts"],
    lowers: true,
    lines: ["Lowers the bar: packages/taste/src/tree/a.test.ts skips 1 more test."],
  },
)

same(
  "a change too large for a patch is read and judged",
  judged([{ name: "scripts/wait.mjs", status: "modified", patch: null }], {
    "fork:scripts/wait.mjs": threshold,
    "head:scripts/wait.mjs": threshold.replace("5", "9"),
  }),
  {
    read: ["fork:scripts/wait.mjs", "head:scripts/wait.mjs"],
    lowers: true,
    lines: [
      "Lowers the bar: In scripts/wait.mjs, export const timeoutSeconds = 5 became export const timeoutSeconds = 9.",
      "Listed for the owner: scripts/wait.mjs decides what ci checks.",
    ],
  },
)

console.log("bar reads tests passed")

const coloured = [
  "2026-11-15T22:35:41Z \u001b[31m\u23af\u23af\u001b[39m\u001b[1m\u001b[41m Unhandled Rejection \u001b[49m\u001b[22m",
  "2026-11-15T22:35:42Z \u001b[2mtimeout-minutes: 5\u001b[22m",
  "",
].join("\n")
const flag = "--allow-escape-sequences"
const escaped = /[\u001b\u009b]/
const newGh = (sides) => (args) => {
  const [endpoint] = args
  const text = sides[endpoint]
  if (escaped.test(text) && !args.includes(flag)) {
    throw Object.assign(new Error("gh failed"), {
      stderr: `the response contains terminal escape sequences; pass ${flag} to output it anyway`,
    })
  }
  return text
}

same(
  "a gh that knows the escape flag is asked for raw bytes",
  rawFlags(`  ${flag}   Allow printing terminal escape sequences`),
  [flag],
)
same("a gh that does not know the flag is not passed it", rawFlags("  --jq string   Query to select values"), [])

const logFile = "scripts/red-main/check-main.log"
const fixtureSides = {
  [contents("o/r", "fork", logFile)]: coloured,
  [contents("o/r", "head", logFile)]: coloured.replace("timeout-minutes: 5", "timeout-minutes: 9"),
  [contents("o/r", "fork", "metrics.json")]: metrics,
  [contents("o/r", "head", "metrics.json")]: metrics,
}
const read = githubText("o/r", newGh(fixtureSides), () => [flag])

const refusal = (() => {
  try {
    githubText("o/r", newGh(fixtureSides), () => [])("fork", logFile)
    return "read"
  } catch (error) {
    return error.stderr
  }
})()
same("without the flag a new gh refuses the coloured file", refusal.includes(flag), true)

same("a file holding escape sequences reaches the check byte for byte", read("fork", logFile), coloured)

const colouredResult = verdict({
  reasons: readReasons({
    text: read,
    fork: "fork",
    head: "head",
    listed: [{ name: logFile, status: "modified", patch: null }],
  }),
})
same("a raised limit in a coloured log is still judged", colouredResult.lowers, true)
same("the judged line keeps the file's own bytes", escaped.test(colouredResult.lines[0]), true)
same(
  "a printed line shows escape sequences as text",
  colouredResult.lines.map(printable)[0],
  "Lowers the bar: In scripts/red-main/check-main.log, 2026-11-15T22:35:42Z \\u001b[2mtimeout-minutes: 5\\u001b[22m became 2026-11-15T22:35:42Z \\u001b[2mtimeout-minutes: 9\\u001b[22m.",
)
same(
  "no printed line holds an escape sequence",
  colouredResult.lines.map(printable).some((line) => escaped.test(line)),
  false,
)

console.log("bar escape tests passed")
