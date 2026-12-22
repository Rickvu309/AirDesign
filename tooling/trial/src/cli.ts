import { execFileSync } from "node:child_process"
import { mkdirSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { parseArgs } from "node:util"
import type { Clock } from "./attempt.ts"
import { stopLeftScopes } from "./exec.ts"
import { startOf, stopTrial } from "./stop.ts"
import { formatTally } from "./format.ts"
import {
  judgedRound,
  judgeModels,
  keepRound,
  recordDecider,
  roundOf,
  runJudge,
  scoreFolder,
  scoreLine,
  splitLines,
  type Ask,
} from "./judge.ts"
import { askWith } from "./judge-ask.ts"
import { commitOf, gitHistory, runReplay, sidesOf } from "./replay.ts"
import { physical, runners } from "./runner.ts"
import { removeLeftFolders } from "./scratch.ts"
import { tally, type Tally } from "./tally.ts"
import { loadTask, pickArms, SetupError, type Task, withModel } from "./task.ts"
import {
  checkFolder,
  lockFolder,
  makePlan,
  mixedHeads,
  readPlan,
  readRecords,
  runTrial,
  startFolder,
  type Group,
  type Plan,
} from "./trial.ts"

export type Io = { readonly out: (text: string) => void; readonly err: (text: string) => void }

export type CliOptions = {
  readonly cwd?: string
  readonly now?: Clock
  readonly wiped?: readonly string[]
  readonly ask?: (task: Task) => Ask
  readonly lock?: (job: string) => Promise<() => Promise<unknown>>
}

const wipedOnReboot = ["/tmp", "/var/tmp", "/dev/shm"]

const stopPoll = 250
const stopTries = 480

const usage = `usage: trial <command> [options]

commands:
  run <task.json> --arms a,b [--runs n]    run each arm n times (default 5), alternating a b b a, and test the difference
  noise <task.json> --arm a [--runs n]     run one arm 2n times as two halves and test it against itself
  show <folder>                            tally a finished or stopped trial folder again, without running agents
  stop <folder>                            stop the trial running in <folder>: only the process its lock names, which stops its runs
  judge <folder> --cap <usd>               ask two judge models in both orders which exhibit lands its claim better:
                                           one arm against --refs <dir>/<brief>.png, or the second arm against the first;
                                           a pair is decided only when both orders name the same slide
                                           split: the two display orders named different slides, so the pair counts for
                                           neither side; only a third judge read in both orders (--decides) settles it
  judge <folder> --decides <answers.json>  record a third judge's answers on split pairs, {model, vendor, answers:
                                           {<pair>: {ab: {pick, reason}, ba: {pick, reason}}}}; it settles a pair only
                                           when its own two orders agree, and asks no model
  replay [folder]                          replay saved transcripts' tool calls on --base and --head with no model call,
                                           and say what moved: refusals, answers, findings and drawings (default folder:
                                           tooling/trial/replay-sample)

A task file is code: trial runs its setup, checks, judge and agent command as you.

options:
  --out <dir>          trial folder (default .trial/<task>-<time>); give the same folder again to finish a stopped trial
  --retries <n>        reruns of a void run before giving up on it (default 2)
  --retry-wait <s>     seconds before a rerun, times the try number (default 30)
  --dry-run            print the plan and write nothing
  --briefs a,b         run only these briefs of a task that has briefs
  --model <id>         run every arm on this model in place of the task's own
  --cap <usd>          judge: the most it may spend on judges, its ledger included; it stops before a call would pass it
  --refs <dir>         judge: a folder of reference pictures named <brief>.png, kept outside the repository
  --dry, --dry-run     judge: write the pairs and print the planned calls and cost, asking no model
  --pr <number>        replay: measure a pull request: its merge commit (or open head) against the commit
                       before its first commit, which GitHub names; landed commits are rebased, so a merge
                       commit's parent is the pull request's own previous commit and never its base
  --base <ref>         replay: the commit to compare against (default: before the pull request --head came
                       from when it is on main, else where the head left origin/main); a base inside the
                       head's own pull request is refused
  --head <ref>         replay: the commit to measure (default: this work tree, uncommitted changes included)
  --jobs <n>           replay: transcripts replayed at once on each side (default 4)
  --json               machine-readable output

exit: 0 done, 1 something to act on (runs missing, a stopped trial, an arm that differs from itself), 2 usage or setup error`

const parse = (args: readonly string[]) =>
  parseArgs({
    args: [...args],
    allowPositionals: true,
    options: {
      arms: { type: "string" },
      arm: { type: "string" },
      runs: { type: "string", default: "5" },
      out: { type: "string" },
      retries: { type: "string", default: "2" },
      "retry-wait": { type: "string", default: "30" },
      "dry-run": { type: "boolean", default: false },
      cap: { type: "string" },
      refs: { type: "string" },
      dry: { type: "boolean", default: false },
      briefs: { type: "string" },
      model: { type: "string" },
      base: { type: "string" },
      head: { type: "string" },
      pr: { type: "string" },
      jobs: { type: "string", default: "4" },
      decides: { type: "string" },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  })

const count = (value: string, flag: string, least: number): number => {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < least)
    throw new SetupError(`${flag} must be a whole number of at least ${least}`)
  return parsed
}

const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15)

type Values = ReturnType<typeof parse>["values"]

const pickBriefs = (task: Task, wanted: string | undefined): string[] => {
  const all = Object.keys(task.briefs ?? {})
  if (wanted === undefined) return all
  const names = wanted.split(",").filter((name) => name !== "")
  const unknown = names.filter((name) => !all.includes(name))
  if (unknown.length > 0)
    throw new SetupError(`no brief ${unknown.join(", ")} in ${task.file}; it has ${all.join(", ")}`)
  return names
}

const tallied = (folder: string, plan: Plan): Tally => {
  const records = readRecords(folder)
  const mixed = mixedHeads(records)
  if (mixed !== undefined) throw new SetupError(mixed)
  return tally(plan, records, plan.primary)
}

const refuseWiped = (folder: string, task: string, wiped: readonly string[]): void => {
  const at = physical(folder)
  const root = wiped.find((each) => at === each || at.startsWith(`${each}/`))
  if (root !== undefined)
    throw new SetupError(
      `--out ${folder} sits under ${root}, which a reboot wipes; pass a folder that lasts, such as ~/trials/${task}`,
    )
}

const report = (
  io: Io,
  json: boolean,
  folder: string,
  plan: Plan,
  result: Tally,
  extra: Record<string, unknown>,
  lines: string[],
) => {
  if (json) io.out(JSON.stringify({ folder, ...extra, tally: result }, null, 2))
  else io.out([formatTally(result, folder, plan.command), ...lines].join("\n"))
}

const exitFor = (result: Tally, stopped: boolean): number =>
  stopped || result.missing.length > 0 || (result.kind === "noise" && result.tests.some((each) => each.differs)) ? 1 : 0

const start = async (
  command: "run" | "noise",
  target: string,
  values: Values,
  io: Io,
  cwd: string,
  now: Clock,
  wiped: readonly string[],
): Promise<number> => {
  const task = withModel(loadTask(path.resolve(cwd, target)), values.model)
  const runs = count(values.runs, "--runs", 1)
  const names =
    command === "run"
      ? (values.arms ?? "").split(",").filter((name) => name !== "")
      : values.arm === undefined
        ? []
        : [values.arm]
  if (names.length === 0) throw new SetupError(command === "run" ? "run needs --arms a,b" : "noise needs --arm <name>")
  if (new Set(names).size !== names.length)
    throw new SetupError(`--arms names an arm twice; to measure an arm against itself use \`trial noise\``)
  const arms = pickArms(task, names)
  const plain: Group[] =
    command === "run"
      ? arms.map((arm) => ({ label: arm.name, arm: arm.name }))
      : [1, 2].map((half) => ({ label: `${arms[0]!.name}-${half}`, arm: arms[0]!.name }))
  const groups: Group[] =
    task.briefs === undefined
      ? plain
      : pickBriefs(task, values.briefs).flatMap((brief) =>
          plain.map((group) => ({ ...group, label: `${brief}-${group.label}`, brief })),
        )
  const folder = path.resolve(cwd, values.out ?? path.join(".trial", `${task.name}-${stamp()}`))
  const flag = `${command === "run" ? `--arms ${names.join(",")}` : `--arm ${names[0]}`}${values.briefs === undefined ? "" : ` --briefs ${values.briefs}`}${values.model === undefined ? "" : ` --model ${values.model}`}`
  const plan = makePlan(
    command,
    task,
    groups,
    runs,
    `trial ${command} ${task.file} ${flag} --runs ${runs} --out ${folder}`,
  )
  refuseWiped(folder, task.name, wiped)
  checkFolder(task, folder)
  if (values["dry-run"]) {
    if (values.json) io.out(JSON.stringify({ folder, plan }, null, 2))
    else
      io.out(
        [
          `would run ${plan.slots.length} runs into ${folder}, in this order:`,
          plan.slots.map((slot) => slot.id).join(" "),
        ].join("\n"),
      )
    return 0
  }
  const retries = count(values.retries, "--retries", 0)
  const retryWaitMs = count(values["retry-wait"], "--retry-wait", 0) * 1000
  mkdirSync(folder, { recursive: true })
  const release = lockFolder(folder)
  let outcome: Awaited<ReturnType<typeof runTrial>>
  try {
    startFolder(plan, folder)
    outcome = await runTrial(task, plan, folder, { retries, retryWaitMs, now, progress: (line) => io.err(line) })
  } finally {
    release()
  }
  const result = tallied(folder, plan)
  const stopped =
    outcome.stopped === undefined
      ? []
      : [
          `stopped: ${outcome.stopped.reason} on ${outcome.stopped.slot}${outcome.stopped.reason === "usage-limit" ? "" : " after every retry"}; finished runs are kept. Once the limit resets, run: ${plan.command}`,
          `To give this trial up instead, run: touch ${path.join(folder, "abandoned")}; then pnpm sweep lists its checkouts.`,
        ]
  report(
    io,
    values.json,
    folder,
    plan,
    result,
    { ran: outcome.ran, voids: outcome.voids, stopped: outcome.stopped ?? null },
    stopped,
  )
  return exitFor(result, outcome.stopped !== undefined)
}

const judgedLines = (folder: string, plan: Plan): { lines: string[]; score?: unknown } => {
  const round = judgedRound(folder)
  if (round === undefined) return { lines: [] }
  const score = scoreFolder(folder, plan, round, judgeModels)
  return { lines: ["", scoreLine(score, round)], score }
}

const show = (target: string, values: Values, io: Io, cwd: string): number => {
  const folder = path.resolve(cwd, target)
  const plan = readPlan(folder)
  const result = tallied(folder, plan)
  const judged = judgedLines(folder, plan)
  report(
    io,
    values.json,
    folder,
    plan,
    result,
    judged.score === undefined ? {} : { judged: judged.score },
    judged.lines,
  )
  return exitFor(result, false)
}

const money = (usd: number) => `$${usd.toFixed(2)}`

const judge = async (
  target: string,
  values: Values,
  io: Io,
  cwd: string,
  ask: ((task: Task) => Ask) | undefined,
): Promise<number> => {
  const folder = path.resolve(cwd, target)
  const plan = readPlan(folder)
  if (values.decides !== undefined) {
    const round = judgedRound(folder)
    if (round === undefined) throw new SetupError("--decides settles splits of a judged round; run trial judge first")
    const settledPairs = recordDecider(folder, plan, round, path.resolve(cwd, values.decides))
    const score = scoreFolder(folder, plan, round, judgeModels)
    io.out([`recorded a third judge on ${settledPairs} split pairs`, scoreLine(score, round)].join("\n"))
    return 0
  }
  const cap = Number(values.cap)
  if (values.cap === undefined || !(Number.isFinite(cap) && cap > 0))
    throw new SetupError("judge needs --cap <dollars>, the most it may spend on judges, such as --cap 25")
  const round = roundOf(plan, values.refs === undefined ? undefined : path.resolve(cwd, values.refs))
  const task = loadTask(plan.task)
  const runner = runners[task.agent.runner]
  if (runner === undefined) throw new SetupError(`no runner "${task.agent.runner}"`)
  keepRound(folder, round)
  const dry = values.dry || values["dry-run"]
  const result = await runJudge(folder, round, {
    cap,
    dry,
    models: judgeModels,
    ask: (ask ?? ((each: Task) => askWith(each, runner)))(task),
    say: (line) => io.err(line),
  })
  const score = scoreFolder(folder, plan, round, judgeModels)
  const lines = [
    `${result.planned} judge calls planned, ${result.waiting} still to ask, about ${money(result.plannedUsd)}; ${money(result.spentUsd)} spent so far, cap ${money(cap)}`,
    ...(dry
      ? [`dry: wrote ${result.waiting} pairs under ${path.join(folder, "judge", "pairs")} and asked no model`]
      : []),
    ...(result.stopped === undefined ? [] : [result.stopped]),
    scoreLine(score, round),
    ...splitLines(folder, score),
  ]
  if (values.json) io.out(JSON.stringify({ folder, judge: result, score }, null, 2))
  else io.out(lines.join("\n"))
  return result.stopped === undefined ? 0 : 1
}

export const sampleFolder = path.join(import.meta.dirname, "..", "replay-sample")

const defaultLock = async (job: string) => {
  const lock = (await import(path.join(import.meta.dirname, "..", "..", "check", "machine-lock.mjs"))) as {
    readonly takeMachineLock: (options: { readonly job: string }) => Promise<() => Promise<unknown>>
  }
  return lock.takeMachineLock({ job })
}

const replay = async (target: string | undefined, values: Values, io: Io, cwd: string, options: CliOptions) => {
  const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8" }).trim()
  const { base, head } = sidesOf(
    {
      ...(values.pr === undefined ? {} : { pr: count(values.pr, "--pr", 1) }),
      ...(values.base === undefined ? {} : { base: values.base }),
      ...(values.head === undefined ? {} : { head: values.head }),
    },
    gitHistory(repo),
    commitOf(repo, "HEAD"),
  )
  const report = await runReplay({
    source: path.resolve(cwd, target ?? sampleFolder),
    out: path.resolve(cwd, values.out ?? path.join(os.homedir(), "trials", `replay-${path.basename(repo)}`)),
    repo,
    base,
    head,
    jobs: count(values.jobs, "--jobs", 1),
    say: (line) => io.err(line),
    lock: options.lock ?? defaultLock,
  })
  if (values.json) io.out(JSON.stringify({ verdict: report.verdict, report: report.text }, null, 2))
  else io.out(report.text.trimEnd())
  return report.verdict === "same" ? 0 : 1
}

const fail = (io: Io, json: boolean, message: string, withUsage: boolean): number => {
  if (json) io.out(JSON.stringify({ error: message }))
  else io.err(withUsage ? `${message}\n\n${usage}` : message)
  return 2
}

export const runCli = async (args: readonly string[], io: Io, options: CliOptions = {}): Promise<number> => {
  const cwd = options.cwd ?? process.cwd()
  const json = args.includes("--json")
  let parsed: ReturnType<typeof parse>
  try {
    parsed = parse(args)
  } catch (error) {
    return fail(io, json, error instanceof Error ? error.message : String(error), true)
  }
  const { values, positionals } = parsed
  const [command, target, ...extra] = positionals
  if (values.help) {
    io.out(usage)
    return 0
  }
  if (
    command === undefined ||
    (target === undefined && command !== "replay") ||
    extra.length > 0 ||
    !["run", "noise", "show", "judge", "stop", "replay"].includes(command)
  )
    return fail(
      io,
      json,
      command === undefined
        ? "trial needs a command"
        : `trial ${command} ${target ?? ""}`.trim() + " is not a command trial knows",
      true,
    )
  if (command === "replay") {
    try {
      return await replay(target, values, io, cwd, options)
    } catch (error) {
      return fail(io, json, error instanceof Error ? error.message : String(error), false)
    }
  }
  if (target === undefined) return fail(io, json, "trial needs a folder", true)
  if (command === "stop") {
    const { code, message } = await stopTrial(path.resolve(cwd, target), {
      startOf,
      signal: (pid) => process.kill(pid, "SIGINT"),
      settle: () => sleep(stopPoll),
      tries: stopTries,
    })
    if (json) io.out(JSON.stringify({ code, message }))
    else if (code === 0) io.out(message)
    else io.err(message)
    return code
  }
  const stray = stopLeftScopes()
  if (stray > 0) io.err(`trial: stopped ${stray} control group(s) of runs a killed trial left running`)
  const left = removeLeftFolders()
  if (left.length > 0) io.err(`trial: removed ${left.length} run folder(s) a killed trial left: ${left.join(", ")}`)
  try {
    if (command === "show") return show(target, values, io, cwd)
    if (command === "judge") return await judge(target, values, io, cwd, options.ask)
    return await start(
      command as "run" | "noise",
      target,
      values,
      io,
      cwd,
      options.now ?? Date.now,
      options.wiped ?? wipedOnReboot,
    )
  } catch (error) {
    return fail(io, json, error instanceof Error ? error.message : String(error), false)
  }
}
