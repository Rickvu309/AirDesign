import type { RunRecord } from "./attempt.ts"
import { fisherExact, holm, medianOf, rankSum, rateDifference, shift, type Interval } from "./stats.ts"
import type { Primary } from "./task.ts"
import type { Plan } from "./trial.ts"
import type { VoidReason } from "./transcript.ts"

export const costs = [
  "turns",
  "requests",
  "toolCalls",
  "toolErrors",
  "denials",
  "tokensIn",
  "tokensOut",
  "seconds",
  "costUsd",
] as const

export type Cost = (typeof costs)[number]

export type Metric = Cost | "score"

export const leastRuns = 5

export const alpha = 0.05

export type Spread = { readonly median: number; readonly min: number; readonly max: number; readonly n: number }

export type GroupTally = {
  readonly label: string
  readonly arm: string
  readonly planned: number
  readonly finished: number
  readonly passed: number
  readonly failed: number
  readonly cut: number
  readonly voids: Readonly<Partial<Record<VoidReason, number>>>
  readonly tools: Readonly<Record<string, number>>
  readonly spreads: Readonly<Partial<Record<Cost, Spread>>>
  readonly others: Readonly<Partial<Record<Cost, Spread>>>
  readonly score?: Spread
}

export type Test = {
  readonly base: string
  readonly other: string
  readonly metric: Primary
  readonly sizes: readonly [number, number]
  readonly change: Interval
  readonly percent: Interval | null
  readonly p: number
  readonly adjusted: number
  readonly differs: boolean
}

export type Skipped = {
  readonly base: string
  readonly other: string
  readonly metric: Primary
  readonly sizes: readonly [number, number]
}

export type Tally = {
  readonly kind: Plan["kind"]
  readonly task: string
  readonly primary: Primary | null
  readonly tests: readonly Test[]
  readonly skipped: readonly Skipped[]
  readonly described: readonly Metric[]
  readonly groups: readonly GroupTally[]
  readonly missing: readonly string[]
}

export const spreadOf = (values: readonly number[]): Spread | undefined => {
  if (values.length === 0) return undefined
  const sorted = values.toSorted((a, b) => a - b)
  return { median: medianOf(sorted), min: sorted[0]!, max: sorted.at(-1)!, n: sorted.length }
}

type Done = RunRecord & { readonly outcome: Extract<RunRecord["outcome"], { kind: "done" }> }

const isDone = (record: RunRecord): record is Done => record.outcome.kind === "done"

const costOf = (record: RunRecord, metric: Cost): number =>
  metric === "seconds" ? record.seconds : (record.counts[metric] ?? 0)

const spreads = (records: readonly RunRecord[]): Partial<Record<Cost, Spread>> =>
  Object.fromEntries(
    costs.flatMap((metric) => {
      const found = spreadOf(records.map((record) => costOf(record, metric)))
      return found === undefined ? [] : [[metric, found]]
    }),
  )

const scores = (records: readonly Done[]): number[] => records.flatMap((record) => record.outcome.score ?? [])

const tallyGroup = (plan: Plan, label: string, arm: string, records: readonly RunRecord[]): GroupTally => {
  const mine = records.filter((record) => record.group === label)
  const done = mine.filter(isDone)
  const passed = done.filter((record) => record.outcome.status === "passed")
  const voids: Partial<Record<VoidReason, number>> = {}
  for (const record of mine)
    if (record.outcome.kind === "void") voids[record.outcome.reason] = (voids[record.outcome.reason] ?? 0) + 1
  const tools: Record<string, number> = {}
  for (const record of done)
    for (const [name, count] of Object.entries(record.counts.tools)) tools[name] = (tools[name] ?? 0) + count
  const score = spreadOf(scores(done))
  return {
    label,
    arm,
    planned: plan.runs,
    finished: done.length,
    passed: passed.length,
    failed: done.filter((record) => record.outcome.status === "failed").length,
    cut: done.filter((record) => record.outcome.status === "cut").length,
    voids,
    tools,
    spreads: spreads(passed),
    others: spreads(done.filter((record) => record.outcome.status !== "passed")),
    ...(score === undefined ? {} : { score }),
  }
}

type Pending = Omit<Test, "adjusted" | "differs">

const sample = (records: readonly RunRecord[], label: string, metric: Metric): number[] => {
  const done = records.filter((record): record is Done => record.group === label && isDone(record))
  if (metric === "score") return scores(done)
  return done.filter((record) => record.outcome.status === "passed").map((record) => costOf(record, metric))
}

const percentOf = (change: Interval, base: number): Interval | null =>
  base === 0
    ? null
    : { estimate: (change.estimate / base) * 100, low: (change.low / base) * 100, high: (change.high / base) * 100 }

const test = (
  records: readonly RunRecord[],
  base: GroupTally,
  other: GroupTally,
  metric: Primary,
): Pending | Skipped => {
  if (metric === "passed") {
    const sizes = [base.finished, other.finished] as const
    if (Math.min(...sizes) < leastRuns) return { base: base.label, other: other.label, metric, sizes }
    return {
      base: base.label,
      other: other.label,
      metric,
      sizes,
      change: rateDifference(base.passed, base.finished, other.passed, other.finished),
      percent: null,
      p: fisherExact(base.passed, base.finished, other.passed, other.finished),
    }
  }
  const a = sample(records, base.label, metric)
  const b = sample(records, other.label, metric)
  const sizes = [a.length, b.length] as const
  if (Math.min(...sizes) < leastRuns) return { base: base.label, other: other.label, metric, sizes }
  const change = shift(a, b)
  return {
    base: base.label,
    other: other.label,
    metric,
    sizes,
    change,
    percent: percentOf(change, medianOf(a)),
    p: rankSum(a, b),
  }
}

const familyFor = (primary: Primary | undefined, base: GroupTally, other: GroupTally): Primary[] => {
  if (primary === "passed") return ["passed"]
  if (primary !== undefined) return ["passed", primary]
  const both = (metric: Metric) =>
    metric === "score"
      ? base.score !== undefined && other.score !== undefined
      : base.spreads[metric] !== undefined && other.spreads[metric] !== undefined
  return ["passed", ...[...costs, "score" as const].filter(both)]
}

export const tally = (plan: Plan, records: readonly RunRecord[], primary?: Primary): Tally => {
  const groups = plan.groups.map((group) => tallyGroup(plan, group.label, group.arm, records))
  const [base, ...others] = groups
  const tried =
    base === undefined || plan.groups.some((group) => group.brief !== undefined)
      ? []
      : others.flatMap((other) => familyFor(primary, base, other).map((metric) => test(records, base, other, metric)))
  const pending = tried.filter((each): each is Pending => "p" in each)
  const adjusted = holm(pending.map((each) => each.p))
  const tests = pending.map((each, at) => ({ ...each, adjusted: adjusted[at]!, differs: adjusted[at]! <= alpha }))
  const finished = new Set(records.filter(isDone).map((record) => record.id))
  const shown: Metric[] = [...costs, "score"].filter((metric) =>
    groups.some((group) =>
      metric === "score"
        ? group.score !== undefined
        : group.spreads[metric as Cost] !== undefined || group.others[metric as Cost] !== undefined,
    ),
  ) as Metric[]
  return {
    kind: plan.kind,
    task: plan.task,
    primary: primary ?? null,
    tests,
    skipped: tried.filter((each): each is Skipped => !("p" in each)),
    described: primary === undefined ? [] : shown.filter((metric) => metric !== primary),
    groups,
    missing: plan.slots.filter((slot) => !finished.has(slot.id)).map((slot) => slot.id),
  }
}
