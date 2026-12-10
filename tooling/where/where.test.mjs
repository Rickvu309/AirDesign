import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { startDetached, waitDetached } from "../worktrees/detach.mjs"
import { same } from "../shared/same.mjs"
import { runner } from "../land-pull/land-git.mjs"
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
  isCrossRepository: false,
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
    if (said.includes("pulls?head")) return ok(JSON.stringify(pulls))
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
  ready: false,
  expectRed: {},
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

const localGitCommands = 10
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
  const gitCommands = []
  const runGit = runner("git", root)
  const code = await where({
    args: parseArgs(["--local", "--json"]),
    git: (args, input) => {
      gitCommands.push(args[0])
      return runGit(args, input)
    },
    gh: () => {
      throw new Error("--local reads no network")
    },
    root,
    say: (text) => lines.push(text),
    machine,
    detachFolder,
  })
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
  same(
    "the local report runs a fixed handful of git commands, none per changed file, so it stays fast under any load",
    gitCommands.length > localGitCommands ? gitCommands : [],
    [],
  )
} finally {
  fs.rmSync(folder, { recursive: true, force: true })
}

const script = fileURLToPath(new URL("./where.mjs", import.meta.url))
const stray = fs.mkdtempSync(path.join(os.tmpdir(), "where-outside-"))
try {
  const spawned = (argv, cwd) => {
    const done = spawnSync(process.execPath, [script, ...argv], { cwd, encoding: "utf8" })
    return { code: done.status, out: done.stdout, err: done.stderr }
  }
  const nowhere = spawned(["--json"], stray)
  same(
    "--json outside a repository prints one JSON document and exits 2",
    [nowhere.code, JSON.parse(nowhere.out).exit, nowhere.err],
    [2, 2, ""],
  )
  const bad = spawned(["--merge", "--json"], stray)
  same(
    "--json with a bad argument prints one JSON document",
    [bad.code, JSON.parse(bad.out).error],
    [2, "--merge is not an argument of pnpm where"],
  )
} finally {
  fs.rmSync(stray, { recursive: true, force: true })
}
const badJson = await report(["--timeout", "soon", "--json"], github().gh)
same("a bad --timeout with --json is JSON too", [badJson.code, badJson.json.exit], [2, 2])

const missing = await report(["99999"], (args) =>
  args[0] === "pr"
    ? {
        status: 1,
        stdout: "",
        stderr: "GraphQL: Could not resolve to a PullRequest with the number of 99999. (repository.pullRequest)",
      }
    : github().gh(args),
)
same(
  "a pull request number that does not exist names the command that lists real ones",
  [missing.code, missing.text],
  [2, `where: no pull request 99999 in ${repository}. List the open ones: gh pr list --repo ${repository}`],
)
const offline = await report(["41"], () => ({
  status: 1,
  stdout: "",
  stderr: 'Post "https://api.github.com/graphql": dial tcp: lookup api.github.com: no such host',
}))
same(
  "a network failure names the command that still answers",
  [
    offline.code,
    offline.text.endsWith(
      "GitHub could not be reached. Run pnpm where --local for this worktree, and pnpm where again once the network is back",
    ),
    offline.text.split("\n").length,
  ],
  [2, true, 1],
)

polls = -100
const stuckText = await report(["41", "--wait", "--timeout", "60"], moving, timing)
same(
  "a wait that reaches its timeout prints one line naming what it still waits for",
  [stuckText.code, stuckText.text],
  [2, "waited 60 s and the ci run of the head is still in motion. Run: pnpm where --wait"],
)
polls = -100
const stuckJson = await report(["41", "--wait", "--timeout", "60", "--json"], moving, timing)
same("and with --json it is one small JSON document", stuckJson.json, {
  waited: 60,
  waitingFor: "the ci run of the head",
  next: "pnpm where --wait",
  exit: 2,
})

const cancelledRuns = JSON.parse(fixture("pull-2146-runs-cancelled-head.json"))
const cancelledHead = cancelledRuns[0].head
const cancelled = await report(
  ["2146"],
  github({
    pulls: [
      pull({
        number: 2146,
        url: `https://github.com/${repository}/pull/2146`,
        headRefOid: cancelledHead,
        headRefName: "remove-aira-icon-background",
        createdAt: "2026-12-02T00:35:04Z",
      }),
    ],
    runs: cancelledRuns,
  }).gh,
)
same(
  "a cancelled ci run on the head starts a new attempt-1 run by reopening, never a rerun",
  [cancelled.code, cancelled.text.split("\n").at(-1)],
  [
    1,
    "next     ci was cancelled on this head and no run replaced it. Start one: gh pr close 2146 && gh pr reopen 2146, then pnpm where --wait. Never gh run rerun",
  ],
)

const evidence = async (name, jobName) =>
  (await report(["41", "--json"], github({ jobs: [{ id: 7, name: jobName }], logs: { 7: fixture(name) } }).gh)).json
    .failures.failures[0].evidence
same(
  "a vitest failure keeps what was expected and what was received",
  await evidence("unit-job-verdict-ceiling.log", "check (source 2/6)"),
  [
    "- Expected:",
    "undefined",
    "+ Received:",
    '"114 failing verdict pairs, above the ceiling of 0 in packages/taste/files/verdict-ceiling.json"',
  ],
)
same(
  "a playwright failure keeps the broken screen it names",
  await evidence("design-job-every-screen.log", "check (design 2/2)"),
  [
    "- Object {}",
    "+ Object {",
    '+   "/screens/s43-05-editor-tools-shapes-expanded": Array [',
    '+     "Error: visible content",',
    "+   ],",
    "+ }",
  ],
)
same(
  "a journey failure keeps the expected and received strings",
  await evidence("journeys-job-slide-background.log", "journeys / journeys"),
  ['Expected substring: "blob:"', 'Received string:    "none"'],
)
const shownEvidence = await report(
  ["41"],
  github({ jobs: [{ id: 7, name: "check (source 2/6)" }], logs: { 7: fixture("unit-job-verdict-ceiling.log") } }).gh,
)
same(
  "the text report prints the evidence under the error",
  shownEvidence.text.includes('      "114 failing verdict pairs, above the ceiling of 0'),
  true,
)

const readme = fs.readFileSync(new URL("./README.md", import.meta.url), "utf8")
same(
  "the README names the fast local command and claims no pnpm time it cannot keep",
  [readme.includes("node tooling/where/where.mjs --local"), /pnpm where --local[^\n]*under 1 s/.test(readme)],
  [true, false],
)

const repo = fs.mkdtempSync(path.join(os.tmpdir(), "where-repo-"))
try {
  const root = path.join(repo, "work")
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" })
  execFileSync("git", ["init", "-q", "-b", "main", root])
  git("config", "user.email", "where@example.com")
  git("config", "user.name", "where")
  git("remote", "add", "origin", `https://github.com/${repository}.git`)
  fs.writeFileSync(path.join(root, "README.md"), "one\n")
  git("add", ".")
  git("commit", "-qm", "base", "--date", "2026-12-05T01:00:00Z")
  git("update-ref", "refs/remotes/origin/main", "HEAD")
  git("switch", "-qc", "stage-columns")
  fs.writeFileSync(path.join(root, "README.md"), "two\n")
  git("commit", "-qam", "two")
  const noNetwork = () => {
    throw new Error("this report reads no network")
  }
  const local = async (argv, extra = {}) => {
    const lines = []
    const code = await where({
      args: parseArgs(argv),
      git: runner("git", root),
      gh: noNetwork,
      ask: noNetwork,
      root,
      say: (text) => lines.push(text),
      machine: path.join(repo, "machine"),
      detachFolder: path.join(repo, "detached"),
      ...extra,
    })
    return { code, text: lines.join("\n") }
  }

  const detachFolder = path.join(repo, "detached")
  startDetached({
    folder: detachFolder,
    root,
    command: [process.execPath, "-e", "console.log('gate refused 2 files'); process.exit(3)"],
    say: () => {},
  })
  await waitDetached({ folder: detachFolder, root, say: () => {} })
  const failedJob = await local(["--local"])
  const log = JSON.parse(
    fs.readFileSync(path.join(detachFolder, fs.readdirSync(detachFolder)[0], "run.json"), "utf8"),
  ).log
  same(
    "a failed detached job of this worktree is something to act on, with the command that shows its output",
    [failedJob.code, failedJob.text.split("\n").at(-1)],
    [
      1,
      `next     the detached job ${process.execPath} -e console.log('gate refused 2 files'); process.exit(3) ended exit 3. Read its output: tail -n 80 ${log}`,
    ],
  )
  git("commit", "-q", "--allow-empty", "-m", "fix", "--date", "2099-01-01T00:00:00Z")
  execFileSync("git", ["-C", root, "commit", "-q", "--amend", "--no-edit", "--allow-empty"], {
    env: { ...process.env, GIT_COMMITTER_DATE: "2099-01-01T00:00:00Z" },
  })
  same("a failed job older than the newest commit no longer blocks", (await local(["--local"])).code, 0)

  git("checkout", "-q", "--detach")
  const detached = await local([])
  same(
    "a detached HEAD says no branch is checked out, names the command that makes one, and reads no network",
    [
      detached.code,
      detached.text.split("\n")[0].startsWith("branch   none, HEAD is detached at "),
      detached.text.includes("pull     none"),
      detached.text.split("\n").at(-1),
    ],
    [1, true, false, "next     no branch is checked out. Make one: git switch -c <name>"],
  )

  const fast = spawnSync(process.execPath, [script, "--local", "--json"], { cwd: root, encoding: "utf8" })
  same("the fast local command answers with JSON", JSON.parse(fast.stdout).local.root, root)
} finally {
  fs.rmSync(repo, { recursive: true, force: true })
}
