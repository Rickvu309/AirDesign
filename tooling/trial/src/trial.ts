import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { probeModel, runAttempt, type Clock, type RunRecord, type Slot } from "./attempt.ts"
import { alive, onExit } from "./exec.ts"
import { holderLine, holderOf } from "./stop.ts"
import { runners, type Runner } from "./runner.ts"
import { SetupError, type Primary, type Task } from "./task.ts"
import type { VoidReason } from "./transcript.ts"

export type Group = { readonly label: string; readonly arm: string; readonly brief?: string }

export type Plan = {
  readonly kind: "run" | "noise"
  readonly task: string
  readonly taskHash: string
  readonly model?: string
  readonly groups: readonly Group[]
  readonly runs: number
  readonly slots: readonly Slot[]
  readonly primary?: Primary
  readonly command: string
  readonly heads?: Readonly<Record<string, string>>
}

export type Progress = (line: string) => void

export type TrialOptions = {
  readonly retries: number
  readonly retryWaitMs: number
  readonly now: Clock
  readonly progress: Progress
}

export type TrialResult = {
  readonly stopped?: { readonly slot: string; readonly reason: VoidReason }
  readonly ran: number
  readonly voids: number
}

const accountWide: ReadonlySet<VoidReason> = new Set(["usage-limit", "rate-limit", "login"])

export const order = (groups: readonly Group[], runs: number): Slot[] =>
  Array.from({ length: runs }, (_, round) =>
    (round % 2 === 0 ? groups : groups.toReversed()).map((group) => ({ group, round })),
  )
    .flat()
    .map(({ group, round }, at) => ({
      id: `${String(at + 1).padStart(2, "0")}-${group.label}`,
      order: at + 1,
      group: group.label,
      arm: group.arm,
      ...(group.brief === undefined ? {} : { brief: group.brief }),
      index: round + 1,
    }))

export const makePlan = (
  kind: Plan["kind"],
  task: Task,
  groups: readonly Group[],
  runs: number,
  command: string,
): Plan => ({
  kind,
  task: task.file,
  taskHash: createHash("sha256").update(readFileSync(task.file)).digest("hex").slice(0, 16),
  ...(task.agent.model === undefined ? {} : { model: task.agent.model }),
  groups,
  runs,
  slots: order(groups, runs),
  ...(task.primary === undefined ? {} : { primary: task.primary }),
  command,
})

export const runnerFor = (task: Task): Runner => {
  const runner = runners[task.agent.runner]
  if (runner === undefined)
    throw new SetupError(`no runner "${task.agent.runner}"; trial knows ${Object.keys(runners).join(", ")}`)
  return runner
}

export const checkFolder = (task: Task, folder: string): void => {
  const leak = runnerFor(task).leaks(path.join(folder, "runs", "x", "1", "workspace"))
  if (leak !== undefined)
    throw new SetupError(
      `${leak} sits above the run folder, so every run's agent would read it; pass --out a folder outside ${path.dirname(leak)}`,
    )
}

const planFile = (folder: string) => path.join(folder, "plan.json")

export const readPlan = (folder: string): Plan => {
  try {
    return JSON.parse(readFileSync(planFile(folder), "utf8")) as Plan
  } catch {
    throw new SetupError(`${folder} is not a trial folder (no plan.json)`)
  }
}

export const startFolder = (plan: Plan, folder: string): void => {
  if (existsSync(planFile(folder))) {
    const earlier = readPlan(folder)
    const same =
      earlier.taskHash === plan.taskHash &&
      (earlier.model === undefined || earlier.model === plan.model) &&
      earlier.primary === plan.primary &&
      earlier.runs === plan.runs &&
      JSON.stringify(earlier.groups) === JSON.stringify(plan.groups)
    if (!same)
      throw new SetupError(`${folder} holds a different trial (task, model, arms or runs changed); pass a new --out`)
    return
  }
  mkdirSync(folder, { recursive: true })
  writeFileSync(planFile(folder), `${JSON.stringify(plan, null, 2)}\n`)
}

export const lockFolder = (folder: string): (() => void) => {
  const file = path.join(folder, "lock")
  for (let tries = 0; ; tries++) {
    try {
      writeFileSync(file, `${holderLine(process.pid)}\n`, { flag: "wx" })
      break
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
      const holder = holderOf(readFileSync(file, "utf8")).pid
      if (tries > 0 || (Number.isInteger(holder) && holder > 0 && alive(holder)))
        throw new SetupError(
          `another trial (pid ${holder}) is running in ${folder}; wait for it to finish or pass another --out`,
        )
      rmSync(file, { force: true })
    }
  }
  const release = () => {
    if (existsSync(file) && holderOf(readFileSync(file, "utf8")).pid === process.pid) rmSync(file, { force: true })
  }
  const forget = onExit(release)
  return () => {
    forget()
    release()
  }
}

const pinHead = (folder: string, arm: string, head: string): void => {
  const plan = readPlan(folder)
  if (plan.heads?.[arm] !== undefined) return
  writeFileSync(planFile(folder), `${JSON.stringify({ ...plan, heads: { ...plan.heads, [arm]: head } }, null, 2)}\n`)
}

export const mixedHeads = (records: readonly RunRecord[]): string | undefined => {
  const arms = new Map<string, Map<string, string[]>>()
  for (const record of records) {
    if (record.head === undefined) continue
    const heads = arms.get(record.arm) ?? new Map<string, string[]>()
    heads.set(record.head, [...(heads.get(record.head) ?? []), record.id])
    arms.set(record.arm, heads)
  }
  for (const [arm, heads] of arms)
    if (heads.size > 1)
      return `arm ${arm} ran on ${heads.size} commits: ${[...heads].map(([head, ids]) => `${head} (${[...new Set(ids)].join(", ")})`).join(", ")}; a trial measures one commit per arm, so start a new --out`
  return undefined
}

const slotDir = (folder: string, slot: string) => path.join(folder, "runs", slot)

export const readRecords = (folder: string): RunRecord[] => {
  const runs = path.join(folder, "runs")
  if (!existsSync(runs)) return []
  return readdirSync(runs)
    .toSorted()
    .flatMap((slot) =>
      readdirSync(slotDir(folder, slot))
        .filter((attempt) => existsSync(path.join(slotDir(folder, slot), attempt, "record.json")))
        .map(
          (attempt) =>
            JSON.parse(readFileSync(path.join(slotDir(folder, slot), attempt, "record.json"), "utf8")) as RunRecord,
        ),
    )
    .toSorted((a, b) => a.order - b.order || a.attempt - b.attempt)
}

const nextAttempt = (folder: string, slot: string): number => {
  const dir = slotDir(folder, slot)
  if (!existsSync(dir)) return 1
  return Math.max(0, ...readdirSync(dir).map(Number).filter(Number.isInteger)) + 1
}

export const runTrial = async (task: Task, plan: Plan, folder: string, options: TrialOptions): Promise<TrialResult> => {
  const runner = runnerFor(task)
  const done = new Set(
    readRecords(folder)
      .filter((record) => record.outcome.kind === "done")
      .map((record) => record.id),
  )
  const waiting = plan.slots.filter((slot) => !done.has(slot.id))
  for (const name of new Set(waiting.map((slot) => slot.arm))) {
    const arm = task.arms[name]
    if (arm !== undefined) await probeModel(task, arm, runner)
  }
  let ran = 0
  let voids = 0
  for (const slot of plan.slots) {
    if (done.has(slot.id)) continue
    const arm = task.arms[slot.arm]
    if (arm === undefined) throw new SetupError(`no arm "${slot.arm}" in ${task.file}`)
    for (let tries = 1; ; tries++) {
      const attempt = nextAttempt(folder, slot.id)
      const at = path.join(slotDir(folder, slot.id), String(attempt))
      mkdirSync(at, { recursive: true })
      if (task.agent.permissions === "skip")
        options.progress(
          `warning: ${slot.id} runs with permissions skipped: the agent can run any command and change any file you can, with no check`,
        )
      const pin = readPlan(folder).heads?.[arm.name]
      const record = await runAttempt({
        task,
        arm,
        slot,
        attempt,
        folder: at,
        runner,
        ...(pin === undefined ? {} : { pin }),
        now: options.now,
        say: options.progress,
      })
      ran++
      if (record.head !== undefined) pinHead(folder, arm.name, record.head)
      if (record.leftRunning !== undefined)
        options.progress(`warning: ${slot.id} left ${record.leftRunning} process(es) that would not stop`)
      if (record.outcome.kind === "done") {
        const how = record.outcome.status === "cut" ? `cut off (${record.outcome.cut})` : record.outcome.status
        const exit =
          record.outcome.exit === 0 || record.outcome.status === "cut" ? "" : ` (agent exit ${record.outcome.exit})`
        options.progress(`${slot.id} ${how}${exit} in ${record.counts.turns} turns, ${record.seconds} s`)
        break
      }
      voids++
      options.progress(`${slot.id} void (${record.outcome.reason}): ${record.outcome.detail.split("\n")[0]}`)
      if (tries > options.retries || record.outcome.reason === "usage-limit") {
        if (accountWide.has(record.outcome.reason))
          return { stopped: { slot: slot.id, reason: record.outcome.reason }, ran, voids }
        break
      }
      if (options.retryWaitMs > 0) await sleep(options.retryWaitMs * tries)
    }
  }
  return { ran, voids }
}
