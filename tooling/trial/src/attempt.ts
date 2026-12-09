import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { loadavg } from "node:os"
import path from "node:path"
import { exec, newMark, onExit, shell, stopMarked, stopping } from "./exec.ts"
import type { Place, Runner } from "./runner.ts"
import { privateFolder } from "./scratch.ts"
import { promptFor, SetupError, type Arm, type Task } from "./task.ts"
import type { Counts, CutReason, VoidReason } from "./transcript.ts"

export type CheckResult = {
  readonly name: string
  readonly passed: boolean
  readonly code: number | null
  readonly timedOut?: boolean
}

export type Status = "passed" | "failed" | "cut"

export type Outcome =
  | { readonly kind: "void"; readonly reason: VoidReason; readonly detail: string }
  | {
      readonly kind: "done"
      readonly status: Status
      readonly exit: number | null
      readonly cut?: CutReason
      readonly checks: readonly CheckResult[]
      readonly score?: number
      readonly judgeError?: string
    }

export type Slot = {
  readonly id: string
  readonly order: number
  readonly group: string
  readonly arm: string
  readonly brief?: string
  readonly index: number
}

export type RunRecord = Slot & {
  readonly attempt: number
  readonly startedAt: string
  readonly load: number
  readonly seconds: number
  readonly head?: string
  readonly model?: string
  readonly stop?: string
  readonly leftRunning?: number
  readonly counts: Counts
  readonly outcome: Outcome
}

export type Clock = () => number

const tail = (text: string) => text.trim().split("\n").slice(-5).join("\n")

type Step = {
  readonly workspace: string
  readonly env: Record<string, string>
  readonly ms: number
  readonly mark: string
}

const prepare = async (label: string, command: string | undefined, step: Step, dir: string) => {
  if (command === undefined) return
  const ran = await shell(command, step.workspace, step.env, step.ms, `${step.mark}${label}:`, true)
  writeFileSync(path.join(dir, `${label}.log`), `${ran.stdout}\n${ran.stderr}`)
  if (ran.code !== 0) {
    const why = ran.timedOut ? `stopped after ${step.ms / 60_000} minutes` : `exit ${ran.code}`
    throw new SetupError(`${label} failed in ${step.workspace} (${why}): ${command}\n${tail(ran.stderr || ran.stdout)}`)
  }
}

const headOf = async (step: Step, file: string): Promise<string | undefined> => {
  if (existsSync(file)) return readFileSync(file, "utf8").trim() || undefined
  if (!existsSync(path.join(step.workspace, ".git"))) return undefined
  const ran = await exec({
    file: "git",
    args: ["rev-parse", "HEAD"],
    cwd: step.workspace,
    env: step.env,
    timeoutMs: 30_000,
    mark: `${step.mark}git:`,
  })
  return ran.code === 0 ? ran.stdout.trim() : undefined
}

const judge = async (command: string, step: Step): Promise<{ score?: number; judgeError?: string }> => {
  const ran = await shell(command, step.workspace, step.env, step.ms, `${step.mark}judge:`)
  const last = ran.stdout.trim().split("\n").at(-1) ?? ""
  const score = Number(last)
  if (ran.code === 0 && last !== "" && Number.isFinite(score)) return { score }
  return { judgeError: `judge ${ran.timedOut ? "timed out" : `exit ${ran.code}`}, last line "${last.slice(0, 80)}"` }
}

export type AttemptInput = {
  readonly task: Task
  readonly arm: Arm
  readonly slot: Slot
  readonly attempt: number
  readonly folder: string
  readonly runner: Runner
  readonly pin?: string
  readonly now: Clock
  readonly say: (line: string) => void
}

const parentEnv = (): Record<string, string> =>
  Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined))

const probeMinutes = 2

export const probeModel = async (task: Task, arm: Arm, runner: Runner): Promise<void> => {
  const scratch = privateFolder()
  const workspace = path.join(scratch.dir, "workspace")
  const home = path.join(scratch.dir, "home")
  const state = path.join(home, ".claude")
  const tmp = path.join(scratch.dir, "tmp")
  for (const dir of [workspace, state, tmp]) mkdirSync(dir, { recursive: true, mode: 0o700 })
  const place = { workspace, state, home, tmp, parent: parentEnv(), given: { TRIAL_PROBE: "1", ...arm.env } }
  const asked: Task = {
    ...task,
    prompt: "Answer with the one word ok.",
    agent: { ...task.agent, tools: [], args: ["--max-turns", "1"] },
  }
  const mark = `${newMark()}:probe:`
  try {
    const launch = runner.launch(asked, place)
    const transcript = path.join(scratch.dir, "probe.jsonl")
    const ran = await exec({ ...launch, cwd: workspace, timeoutMs: probeMinutes * 60_000, stdoutTo: transcript, mark })
    const found = ran.timedOut
      ? { reason: "timeout", detail: `no answer in ${probeMinutes} minutes` }
      : runner.read(readFileSync(transcript, "utf8")).void
    if (found !== undefined)
      throw new SetupError(
        `arm ${arm.name}'s agent did not answer one request before setup (${found.reason}: ${found.detail.split("\n")[0]}). Nothing was set up. Check its sign-in and limits, then run the same command again.`,
      )
  } finally {
    runner.finish(place, false)
    scratch.release()
    await stopMarked(mark)
  }
}

export const runAttempt = async (input: AttemptInput): Promise<RunRecord> => {
  const { task, arm, slot, attempt, folder, runner } = input
  const workspace = path.join(folder, "workspace")
  mkdirSync(workspace, { recursive: true })
  const scratch = privateFolder()
  const home = path.join(scratch.dir, "home")
  const state = path.join(home, ".claude")
  const tmp = path.join(scratch.dir, "tmp")
  for (const dir of [state, tmp]) mkdirSync(dir, { recursive: true, mode: 0o700 })
  const given = {
    TRIAL_TASK_DIR: task.dir,
    TRIAL_WORKSPACE: workspace,
    TRIAL_ARM: arm.name,
    TRIAL_SLOT: slot.id,
    TRIAL_INDEX: String(slot.index),
    TRIAL_ATTEMPT: String(attempt),
    TRIAL_HEAD_FILE: path.join(folder, "head"),
    ...(slot.brief === undefined ? {} : { TRIAL_BRIEF: slot.brief }),
    ...(input.pin === undefined ? {} : { TRIAL_COMMIT: input.pin }),
    ...arm.env,
  }
  const parent = parentEnv()
  const place = { workspace, state, home, tmp, parent, given }
  const run = `${newMark()}:`
  const step: Step = { workspace, env: { ...parent, ...given }, ms: task.stepMinutes * 60_000, mark: run }
  const { teardown } = task
  const forgetTeardown =
    teardown === undefined
      ? () => true
      : onExit(() => {
          spawnSync("sh", ["-c", teardown], { cwd: workspace, env: step.env, stdio: "ignore", timeout: step.ms })
        })
  let closed = false
  const close = (writeBack: boolean) => {
    if (closed) return
    closed = true
    const note = runner.finish(place, writeBack && !stopping())
    scratch.release()
    if (note !== undefined && !stopping()) input.say(note)
  }
  let record: RunRecord | undefined
  try {
    record = await measure(input, step, place, run, close)
  } finally {
    close(false)
    if (teardown !== undefined) {
      const ran = await shell(teardown, workspace, step.env, step.ms, `${run}teardown:`)
      writeFileSync(path.join(folder, "teardown.log"), `exit ${ran.code ?? "timeout"}\n${ran.stdout}\n${ran.stderr}`)
    }
    if (!stopping()) forgetTeardown()
    const left = await stopMarked(run)
    if (record !== undefined && left > 0) record = { ...record, leftRunning: (record.leftRunning ?? 0) + left }
  }
  if (stopping()) throw new SetupError("stopped by a signal; finished runs are kept")
  writeFileSync(path.join(folder, "record.json"), `${JSON.stringify(record, null, 2)}\n`)
  return record
}

const statusOf = (cut: CutReason | undefined, exit: number | null, checks: readonly CheckResult[]): Status =>
  cut !== undefined ? "cut" : exit === 0 && checks.every((each) => each.passed) ? "passed" : "failed"

const measure = async (
  { task, arm, slot, attempt, folder, runner, pin, now }: AttemptInput,
  step: Step,
  place: Place,
  run: string,
  close: (writeBack: boolean) => void,
): Promise<RunRecord> => {
  await prepare("setup", task.setup, step, folder)
  await prepare("arm-setup", arm.setup, step, folder)
  const head = await headOf(step, path.join(folder, "head"))
  if (pin !== undefined && head !== pin)
    throw new SetupError(
      `setup built ${head ?? "no named commit"} for arm ${arm.name}, but this trial pinned it to ${pin}`,
    )
  const startedAt = new Date().toISOString()
  const load = Math.round((loadavg()[0] ?? 0) * 10) / 10
  const launch = runner.launch({ ...task, prompt: promptFor(task, slot.brief) }, place)
  const transcript = path.join(folder, "transcript.jsonl")
  const started = now()
  const ran = await exec({
    ...launch,
    cwd: step.workspace,
    timeoutMs: task.agent.minutes * 60_000,
    stdoutTo: transcript,
    mark: `${run}agent:`,
  })
  const seconds = Math.round((now() - started) / 100) / 10
  writeFileSync(path.join(folder, "agent-stderr.log"), ran.stderr)
  const reading = runner.read(readFileSync(transcript, "utf8"))
  const found = ran.timedOut
    ? { reason: "timeout" as const, detail: `stopped after ${task.agent.minutes} minutes` }
    : reading.void
  close(found === undefined && ran.left === 0)
  let outcome: Outcome
  if (found !== undefined) outcome = { kind: "void", ...found }
  else {
    const checks: CheckResult[] = []
    for (const check of task.checks) {
      const done = await shell(check.run, step.workspace, step.env, step.ms, `${run}check-${checks.length + 1}:`)
      writeFileSync(path.join(folder, `check-${checks.length + 1}.log`), `${done.stdout}\n${done.stderr}`)
      checks.push({
        name: check.name,
        passed: done.code === 0,
        code: done.code,
        ...(done.timedOut ? { timedOut: true } : {}),
      })
    }
    const judged = task.judge === undefined ? {} : await judge(task.judge, step)
    outcome = {
      kind: "done",
      status: statusOf(reading.cut, ran.code, checks),
      exit: ran.code,
      ...(reading.cut === undefined ? {} : { cut: reading.cut }),
      checks,
      ...judged,
    }
  }
  const record: RunRecord = {
    ...slot,
    attempt,
    startedAt,
    load,
    seconds,
    ...(head === undefined ? {} : { head }),
    ...(reading.model === undefined ? {} : { model: reading.model }),
    ...(reading.stop === undefined ? {} : { stop: reading.stop }),
    ...(ran.left > 0 ? { leftRunning: ran.left } : {}),
    counts: reading.counts,
    outcome,
  }
  return record
}
