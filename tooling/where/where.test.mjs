import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { startDetached, waitDetached } from "../../scripts/detach.mjs"
import { same } from "../../scripts/same.mjs"
import { runner } from "../../scripts/land-git.mjs"
import { parseArgs, where } from "./where.mjs"

const repository = "Owner/AirDesign"
const fixture = (name) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")
const ok = (stdout = "") => ({ status: 0, stdout, stderr: "" })
const head = "a".repeat(40)
const mainHead = "b".repeat(40)

const pull = (fields = {}) => ({
  number: 41,
  url: `https://github.com/${repository}/pull/41`,
  title: "Draw the stage columns",
  state: "OPEN",
  headRefOid: head,
  headRefName: "stage-columns",
  createdAt: "2026-12-05T02:00:00Z",
  closedAt: null,
  mergedAt: null,
  mergeable: "MERGEABLE",
  ...fields,
})

const run = (fields = {}) => ({
  id: 900,
  head,
  attempt: 1,
  status: "completed",
  conclusion: "failure",
  event: "pull_request",
  createdAt: "2026-12-05T03:00:00Z",
  startedAt: "2026-12-05T03:00:00Z",
  updatedAt: "2026-12-05T03:08:25Z",
  ...fields,
})

const github = ({
  pulls = [pull()],
  runs = [run()],
  jobs = [],
  logs = {},
  main = run({ id: 800, head: mainHead, conclusion: "success", event: "push" }),
  mainJobs = [],
  files = ["apps/site/src/pages/index.astro"],
  comments = "",
} = {}) => {
  const asked = []
  const gh = (args) => {
    const said = args.join(" ")
    asked.push(said)
    if (said.startsWith("pr view")) return ok(JSON.stringify(pulls[0]))
    if (said.startsWith("pr list")) return ok(JSON.stringify(pulls))
    if (said.includes("branch=main&event=push")) return ok(JSON.stringify(main === undefined ? [] : [main]))
    if (said.includes("/actions/workflows/ci.yml/runs?")) return ok(JSON.stringify(runs))
    if (said.includes("/pulls/41/files")) return ok(files.join("\n"))
    if (said.includes("/runs/800/")) return ok(JSON.stringify(mainJobs))
    if (said.includes("/jobs?per_page=100")) return ok(JSON.stringify(jobs))
    const job = /\/actions\/jobs\/(\d+)\/logs/.exec(said)?.[1]
    if (job !== undefined) return ok(logs[job] ?? "")
    if (said.includes("/issues/41/comments")) return ok(comments)
    return { status: 1, stdout: "", stderr: `no recorded answer for gh ${said}` }
  }
  return { gh, asked }
}

const fakeGit =
  (answers = {}) =>
  (args) => {
    const said = args.join(" ")
    if (said === "remote get-url origin") return ok(`git@github.com:${repository}.git\n`)
    return answers[said] ?? { status: 1, stdout: "", stderr: `no recorded answer for git ${said}` }
  }

const report = async (argv, gh, extra = {}) => {
  const lines = []
  const code = await where({
    args: parseArgs(argv),
    git: fakeGit(),
    gh,
    root: "/nowhere",
    say: (text) => lines.push(text),
    ...extra,
  })
  return { code, text: lines.join("\n"), json: argv.includes("--json") ? JSON.parse(lines.join("\n")) : undefined }
}

same("a number, --wait, --timeout and --json parse", parseArgs(["#41", "--wait", "--timeout", "30", "--json"]), {
  wait: true,
  json: true,
  local: false,
  timeout: 30,
  number: 41,
})
same("an unknown word is a usage fault", parseArgs(["--merge"]).fault, "--merge is not an argument of pnpm where")
same(
  "a timeout must be a positive number",
  parseArgs(["--timeout", "soon"]).fault,
  "--timeout takes a number of seconds above 0",
)

const unit = github({
  jobs: [{ id: 7, name: "check (source 2/6)" }],
  logs: { 7: fixture("unit-job-verdict-ceiling.log") },
})
const red = await report(["41", "--json"], unit.gh)
same("red ci on the head is something to act on", red.code, 1)
same(
  "the failing unit test is named with its first real error, never the check-duration warning",
  red.json.failures.failures.map(({ jobs, file, name, error }) => ({ jobs, file, name, error })),
  [
    {
      jobs: ["check (source 2/6)"],
      file: "packages/taste/src/verdict-ceiling.test.ts",
      name: "keeps the failing verdict pairs at or below the recorded ceiling and counts the provisional ones",
      error: "AssertionError: expected '114 failing verdict pairs, above the …' to be undefined",
    },
  ],
)
same(
  "every change reaches the source job by the change map",
  red.json.failures.failures[0].reached,
  "maybe: the change map says this change can affect check (source 2/6)",
)
same("a green main does not fail the test", red.json.failures.failures[0].onMain, false)
same(
  "land takes no fresh run for a unit step, so the next step is the fix",
  red.json.next,
  "fix packages/taste/src/verdict-ceiling.test.ts: keeps the failing verdict pairs at or below the recorded ceiling and counts the provisional ones, then pnpm gate && pnpm land",
)
same(
  "the failed log is read from the job log route, not gh run view --log-failed",
  unit.asked.some((said) => said.includes("--log-failed")),
  false,
)

const journeys = github({
  jobs: [{ id: 9, name: "journeys / journeys" }],
  logs: { 9: fixture("journeys-job-slide-background.log") },
})
const outside = await report(["41", "--json"], journeys.gh)
same(
  "a journeys failure outside the change takes the one fresh run through land",
  outside.json.next,
  "pnpm land (it takes the one fresh run: the failures are outside this change)",
)
same(
  "a change the map keeps away from journeys does not reach the journey",
  outside.json.failures.failures[0].reached,
  "no: neither the test's imports nor the change map reach it",
)
same(
  "the journey is named with its line and error",
  outside.json.failures.failures.map(({ file, line, name, error }) => [file, line, name, error]),
  [
    [
      "tests/journeys/journeys.spec.ts",
      102,
      "slide-background",
      "Error: expect(received).toContain(expected) // indexOf",
    ],
  ],
)
const used = await report(
  ["41", "--json"],
  github({
    jobs: [{ id: 9, name: "journeys / journeys" }],
    logs: { 9: fixture("journeys-job-slide-background.log") },
    comments: `This is the one fresh run for head ${head}.`,
  }).gh,
)
same(
  "a head whose fresh run is used goes to a fix",
  used.json.next.startsWith("fix tests/journeys/journeys.spec.ts"),
  true,
)

const mainRed = run({ id: 800, head: mainHead, conclusion: "failure", event: "push" })
const shared = await report(
  ["41", "--json"],
  github({
    jobs: [{ id: 9, name: "journeys / journeys" }],
    logs: { 9: fixture("journeys-job-slide-background.log"), 10: fixture("journeys-job-slide-background.log") },
    main: mainRed,
    mainJobs: [{ id: 10, name: "journeys / journeys" }],
  }).gh,
)
same("a test that fails on main too says so", shared.json.failures.failures[0].onMain, true)
same(
  "and the next step waits for main",
  shared.json.next,
  "main fails the same tests. pnpm land waits for main to go green, then takes a run on it",
)

const merged = await report(
  ["41"],
  github({
    pulls: [pull({ state: "MERGED", closedAt: "2026-12-05T04:00:00Z" })],
    runs: [run({ id: 901, conclusion: "success" }), run()],
    jobs: [{ id: 7, name: "check (source 2/6)" }],
    logs: { 7: fixture("unit-job-verdict-ceiling.log") },
  }).gh,
)
same("a merged pull request needs nothing", merged.code, 0)
same(
  "and its last red run is still explained",
  merged.text.includes("last red aaaaaaaa, 8m25s") && merged.text.includes("verdict-ceiling.test.ts"),
  true,
)

const unsigned = await report(["41"], () => ({
  status: 4,
  stdout: "",
  stderr: "To get started with GitHub CLI, please run:  gh auth login",
}))
same(
  "no gh login is a setup error",
  [unsigned.code, unsigned.text],
  [
    2,
    "where: gh is not signed in or not installed (To get started with GitHub CLI, please run:  gh auth login). Run: gh auth login",
  ],
)

let clock = Date.parse("2026-12-05T03:01:00Z")
let polls = 0
const moving = (args) => {
  const said = args.join(" ")
  if (said.includes("/actions/workflows/ci.yml/runs?") && !said.includes("branch=main")) {
    polls += 1
    return ok(
      JSON.stringify([polls < 3 ? run({ status: "in_progress", conclusion: null }) : run({ conclusion: "success" })]),
    )
  }
  return github().gh(args)
}
const timing = { now: () => new Date(clock).toISOString(), sleep: async (ms) => (clock += ms) }
const waited = await report(["41", "--wait"], moving, timing)
same("--wait returns when the run of the head ends", [waited.code, polls], [0, 3])
same("and says how long it waited", waited.text.includes("waited   25s until nothing was in motion"), true)
polls = -100
const stuck = await report(["41", "--wait", "--timeout", "60"], moving, timing)
same("a wait that reaches its timeout exits 2", stuck.code, 2)

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "where-"))
try {
  const root = path.join(folder, "work")
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" })
  fs.mkdirSync(path.join(root, "packages/doom/src"), { recursive: true })
  execFileSync("git", ["init", "-q", "-b", "main", root])
  git("config", "user.email", "where@example.com")
  git("config", "user.name", "where")
  git("remote", "add", "origin", `https://github.com/${repository}.git`)
  fs.writeFileSync(path.join(root, "packages/doom/pack.yml"), "name: doom\n")
  fs.writeFileSync(path.join(root, "README.md"), "one\n")
  git("add", ".")
  git("commit", "-qm", "base")
  git("update-ref", "refs/remotes/origin/main", "HEAD")
  git("switch", "-qc", "stage-columns")
  fs.writeFileSync(path.join(root, "packages/doom/src/frame.ts"), "export {}\n")
  fs.mkdirSync(path.join(root, "scripts"))
  fs.writeFileSync(path.join(root, "scripts/tool.mjs"), "\n")
  git("add", ".")
  git("commit", "-qm", "frame")
  fs.writeFileSync(path.join(root, "README.md"), "two\n")
  const machine = path.join(folder, "machine")
  fs.mkdirSync(path.join(machine, "queue"), { recursive: true })
  fs.writeFileSync(path.join(machine, "queue", `000000000007-${process.pid}`), `check ${root}\n`)
  const detachFolder = path.join(folder, "detached")
  startDetached({
    folder: detachFolder,
    root,
    command: [process.execPath, "-e", "console.log('built 3 files')"],
    say: () => {},
  })
  await waitDetached({ folder: detachFolder, root, say: () => {} })
  const lines = []
  const started = performance.now()
  const code = await where({
    args: parseArgs(["--local", "--json"]),
    git: runner("git", root),
    gh: () => {
      throw new Error("--local reads no network")
    },
    root,
    say: (text) => lines.push(text),
    machine,
    detachFolder,
  })
  const seconds = (performance.now() - started) / 1000
  const local = JSON.parse(lines.join("\n")).local
  same(
    "the local report reads the branch, its distance from main and its changes by pack",
    [code, local.branch, local.ahead, local.behind, local.changed, local.dirty],
    [
      0,
      "stage-columns",
      1,
      0,
      [
        { pack: "packages/doom", files: ["packages/doom/src/frame.ts"] },
        { pack: "scripts", files: ["scripts/tool.mjs"] },
      ],
      ["README.md"],
    ],
  )
  same("a check of this worktree waiting in the queue is named with its place", local.jobs, [
    { kind: "check", state: "waiting", pid: process.pid, lane: "check", place: 1 },
  ])
  same(
    "a finished detached job gives its exit and last line",
    [local.detached.state, local.detached.code, local.detached.last],
    ["ended", 0, "built 3 files"],
  )
  if (seconds >= 1) throw new Error(`the local report took ${seconds.toFixed(2)} s; its limit is 1 s`)
} finally {
  fs.rmSync(folder, { recursive: true, force: true })
}
