import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { shellExit, startDetached, waitDetached, waitingLine, waitingOn } from "./detach.mjs"
import { same } from "../shared/same.mjs"

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "detach-"))
const root = path.join(folder, "worktree")
let runFile
process.on("exit", () => {
  if (runFile && !fs.existsSync(path.join(path.dirname(runFile), "status"))) {
    const { pid } = JSON.parse(fs.readFileSync(runFile, "utf8"))
    try {
      process.kill(-pid, "SIGKILL")
    } catch {}
  }
  fs.rmSync(folder, { recursive: true, force: true })
})
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => process.exit(128 + os.constants.signals[signal]))
}
fs.mkdirSync(root)
const node = (script) => [process.execPath, "-e", script]

const said = []
const started = startDetached({
  folder,
  root,
  command: node(
    "setTimeout(() => { console.log('half'); }, 300); setTimeout(() => { console.log('done'); process.exit(3) }, 2500)",
  ),
  say: (line) => said.push(line),
})
same("a detached run starts", started, 0)
same("and says how to follow it", said.at(-1).includes("pnpm detach --wait"), true)
same(
  "a second run in the same worktree is refused while the first goes on",
  startDetached({ folder, root, command: node(""), say: (line) => said.push(line) }),
  1,
)
same("naming the wait", said.at(-1).includes("pnpm detach --wait"), true)

runFile = path.join(
  folder,
  fs.readdirSync(folder).find((name) => name !== "worktree"),
  "run.json",
)
const record = JSON.parse(fs.readFileSync(runFile, "utf8"))
same(
  "the run sits in its own session, so the end of the call that started it does not end it",
  spawnSync("ps", ["-o", "sid=", "-p", String(record.pid)], { encoding: "utf8" }).stdout.trim(),
  String(record.pid),
)

const startedAt = Date.parse(record.started)
const at = (milliseconds) => () => startedAt + milliseconds
const early = []
same(
  "a wait shorter than the run says it still runs",
  await waitDetached({ folder, root, limitMs: 100, now: at(125000), say: (line) => early.push(line) }),
  75,
)
same("and prints nothing the run has not written", early.slice(0, -1), [])
same(
  "and one line naming how long, what it is on, and the next step",
  early.at(-1),
  waitingLine({ elapsedMs: 125000, on: waitingOn(undefined, record.command) }),
)
same(
  "pnpm is not left to call that wait a failure",
  early.some((line) => line.includes("ELIFECYCLE")),
  false,
)

const untilHalf = Date.now() + 5000
while (!fs.existsSync(record.log) || !fs.readFileSync(record.log, "utf8").includes("half")) {
  if (Date.now() > untilHalf) throw new Error("the run never printed half")
  await new Promise((resolve) => setTimeout(resolve, 10))
}
const mid = []
same(
  "the next wait prints only the lines added since the last one",
  await waitDetached({ folder, root, limitMs: 50, now: at(400000), say: (line) => mid.push(line) }),
  75,
)
same("those lines are only the new ones", mid.slice(0, -1), ["half"])
same("and the status names the latest of them", mid.at(-1), waitingLine({ elapsedMs: 400000, on: "half" }))

const quiet = []
const quietMark = {}
same(
  "a wait with nothing new prints only the status line",
  await waitDetached({
    folder,
    root,
    limitMs: 30,
    now: at(500000),
    say: (line) => quiet.push(line),
    mark: quietMark,
  }),
  75,
)
same("so the line is only the status", quiet, [waitingLine({ elapsedMs: 500000, on: "half" })])

const late = []
same(
  "a wait that sees the end exits with the run's code",
  await waitDetached({ folder, root, limitMs: 20_000, say: (line) => late.push(line) }),
  3,
)
same(
  "it prints the output once, in order",
  late.filter((line) => ["half", "done"].includes(line)),
  ["done"],
)
same("and the end", late.at(-1).includes("exit 3"), true)

const again = []
same(
  "a wait after the end repeats the code",
  await waitDetached({ folder, root, limitMs: 100, say: (line) => again.push(line) }),
  3,
)
same(
  "and prints no output twice",
  again.some((line) => ["half", "done"].includes(line)),
  false,
)

same(
  "another run starts after the first ends",
  startDetached({
    folder,
    root,
    command: node("process.stdout.write('hé'); setTimeout(() => console.log('llo'), 1500)"),
    say: () => {},
  }),
  0,
)
const deadline = Date.now() + 10000
while (!fs.existsSync(record.log) || fs.readFileSync(record.log).length === 0) {
  if (Date.now() > deadline) throw new Error("the run never wrote its partial line")
  await new Promise((resolve) => setTimeout(resolve, 10))
}
same(
  "a bounded wait ends while the partial line is pending",
  await waitDetached({ folder, root, limitMs: 20, say: () => {} }),
  75,
)
const completed = []
same(
  "the next wait finishes",
  await waitDetached({ folder, root, limitMs: 20000, say: (line) => completed.push(line) }),
  0,
)
same("a partial UTF-8 line survives between waits", completed.includes("héllo"), true)

same("a finished run lets the next start", startDetached({ folder, root, command: node(""), say: () => {} }), 0)
same("the last detached run finishes", await waitDetached({ folder, root, limitMs: 20000, say: () => {} }), 0)
same(
  "a worktree with no run has nothing to wait for",
  await waitDetached({ folder, root: path.join(folder, "other"), limitMs: 100, say: () => {} }),
  1,
)

same(
  "a wait names a short latest line in full",
  waitingOn("follow: required checks are running: ci", ["pnpm", "land"]),
  "required checks are running: ci",
)
same(
  "and keeps only the part that says what it is waiting on when the line is long",
  waitingOn(`follow: ${"required checks are running: ci; ".padEnd(180, "x")}`, ["pnpm", "land"]),
  "required checks are running: ci",
)
same(
  "with no latest line it names the job",
  waitingOn(undefined, ["pnpm", "land", "--title", "A long title"]),
  "pnpm land",
)
same(
  "the status line is one line",
  waitingLine({ elapsedMs: 14 * 60 * 1000 + 2000, on: "required checks are running: ci" }).includes("\n"),
  false,
)
same(
  "pnpm detach exits 0 while the job runs, so pnpm prints no ELIFECYCLE line",
  shellExit(75, { npm_lifecycle_event: "detach" }, quietMark.running),
  0,
)
same("a direct run of the file still exits 75 while the job runs", shellExit(75, {}, true), 75)
same("another pnpm script does not take that exit", shellExit(75, { npm_lifecycle_event: "land" }, true), 75)
same("a finished run keeps the job's code", shellExit(3, { npm_lifecycle_event: "detach" }, true), 3)
same("a job that ended on 75 stays 75", shellExit(75, { npm_lifecycle_event: "detach" }), 75)
same("a missing run stays a failure", shellExit(1, { npm_lifecycle_event: "detach" }, true), 1)

const pack = path.join(folder, "pack")
fs.mkdirSync(pack)
fs.writeFileSync(
  path.join(pack, "still.mjs"),
  `import { shellExit } from ${JSON.stringify(path.join(path.dirname(fileURLToPath(import.meta.url)), "detach.mjs"))}\nprocess.exit(shellExit(75, process.env, true))\n`,
)
fs.writeFileSync(
  path.join(pack, "ended.mjs"),
  `import { shellExit } from ${JSON.stringify(path.join(path.dirname(fileURLToPath(import.meta.url)), "detach.mjs"))}\nprocess.exit(shellExit(75))\n`,
)
fs.writeFileSync(
  path.join(pack, "package.json"),
  JSON.stringify({
    private: true,
    scripts: { detach: "node still.mjs", ended: "node ended.mjs", boom: 'node -e "process.exit(75)"' },
  }),
)
const quietPnpm = spawnSync("pnpm", ["run", "detach"], { cwd: pack, encoding: "utf8" })
same("pnpm detach --wait's script exits 0 while the job runs", quietPnpm.status, 0)
same(
  "and pnpm prints no ELIFECYCLE line for it",
  `${quietPnpm.stdout}${quietPnpm.stderr}`.includes("ELIFECYCLE"),
  false,
)
const endedPnpm = spawnSync("pnpm", ["run", "ended"], { cwd: pack, encoding: "utf8" })
same("a job that ended on 75 still fails under pnpm detach", endedPnpm.status, 75)
same(
  "and pnpm names that ending, because it is the job",
  `${endedPnpm.stdout}${endedPnpm.stderr}`.includes("ELIFECYCLE"),
  true,
)
const loudPnpm = spawnSync("pnpm", ["run", "boom"], { cwd: pack, encoding: "utf8" })
same("a real failure still exits with its code", loudPnpm.status, 75)
same("and pnpm still names that failure", `${loudPnpm.stdout}${loudPnpm.stderr}`.includes("ELIFECYCLE"), true)

const exit75 = {}
same("a run that exits 75 starts", startDetached({ folder, root, command: node("process.exit(75)"), say: () => {} }), 0)
const exit75Code = await waitDetached({ folder, root, limitMs: 5000, say: () => {}, mark: exit75 })
same("the wait returns that 75", exit75Code, 75)
same("and does not mark the job as still running", exit75.running, undefined)
same("so pnpm detach keeps the failure", shellExit(exit75Code, { npm_lifecycle_event: "detach" }, exit75.running), 75)

const keptRun = startDetached({
  folder,
  root,
  command: node(
    "console.log('ok lint 1.0s'); console.log('STOPPED at gate: the tests failed'); console.log('follow: merged. pull request 9 is on main.')",
  ),
  say: () => {},
})
same("a run that prints a decision starts", keptRun, 0)
const kept = []
const keptCode = await waitDetached({ folder, root, limitMs: 5000, say: (line) => kept.push(line) })
same("it exits with the run's code", keptCode, 0)
same(
  "a stop, a failure and a merge are printed, and an ok line is too",
  kept.filter((line) => !line.startsWith("detached run")),
  ["ok lint 1.0s", "STOPPED at gate: the tests failed", "follow: merged. pull request 9 is on main."],
)

console.log("detach tests passed")
