import type { DeckScore, Telemetry } from "./deck-bench.js"

export type Arm = { readonly name: string; readonly scores: readonly DeckScore[] }

type Better = "lower" | "higher" | "none"

type Metric = {
  readonly label: string
  readonly better: Better
  readonly of: (score: DeckScore) => number | undefined
}

const share = (pass: boolean) => (pass ? 1 : 0)

const spent = (key: keyof Telemetry) => (score: DeckScore) => score.telemetry[key]

const checked = (of: (score: DeckScore) => number) => (score: DeckScore) =>
  score.defects.checked ? of(score) : undefined

const metrics: readonly Metric[] = [
  { label: "Physics defects per deck", better: "lower", of: checked((score) => score.defects.hard) },
  {
    label: "Decks free of physics defects",
    better: "higher",
    of: checked((score) => share(score.defects.hard === 0)),
  },
  { label: "Advisory findings per deck", better: "lower", of: checked((score) => score.defects.soft) },
  {
    label: "Distinct layouts per slide",
    better: "higher",
    of: ({ variety }) => (variety.slides === 0 ? 0 : variety.layouts / variety.slides),
  },
  { label: "Repeated neighbour layouts", better: "lower", of: (score) => score.variety.repeats },
  { label: "Type scale ratio", better: "none", of: (score) => score.variety.sizes.ratio },
  { label: "Page coverage", better: "none", of: (score) => score.variety.coverage },
  { label: "Blank slides", better: "lower", of: (score) => score.variety.blank },
  {
    label: "Survival checks passed",
    better: "higher",
    of: ({ survival }) =>
      (share(survival.text) +
        share(survival.restyle) +
        share(survival.resize) +
        share(survival.undo) +
        share(survival.export)) /
      5,
  },
  { label: "Brief facts kept", better: "higher", of: (score) => score.brief?.facts },
  { label: "Turns", better: "lower", of: spent("turns") },
  { label: "Tool calls", better: "lower", of: spent("toolCalls") },
  { label: "Ops", better: "lower", of: spent("ops") },
  { label: "Latency ms", better: "lower", of: spent("ms") },
  { label: "Cost", better: "lower", of: spent("cost") },
]

export type ArmRow = {
  readonly label: string
  readonly baseline: number | undefined
  readonly candidate: number | undefined
  readonly verdict: "better" | "worse" | "same" | "differs" | "unknown"
}

const mean = (values: readonly (number | undefined)[]) =>
  values.length === 0 || values.includes(undefined)
    ? undefined
    : (values as readonly number[]).reduce((total, value) => total + value, 0) / values.length

const tolerance = 1e-9

export function compareArms(baseline: Arm, candidate: Arm): readonly ArmRow[] {
  return metrics.map(({ label, better, of }) => {
    const before = mean(baseline.scores.map(of))
    const after = mean(candidate.scores.map(of))
    if (before === undefined || after === undefined)
      return { label, baseline: before, candidate: after, verdict: "unknown" }
    const gain = better === "lower" ? before - after : after - before
    const verdict = Math.abs(gain) <= tolerance ? "same" : better === "none" ? "differs" : gain > 0 ? "better" : "worse"
    return { label, baseline: before, candidate: after, verdict }
  })
}

const shown = (value: number | undefined) =>
  value === undefined ? "n/a" : Number.isInteger(value) ? String(value) : value.toFixed(2)

const marks = { better: "better", worse: "worse", same: "same", differs: "differs", unknown: "n/a" } as const

const decks = ({ scores }: Arm) => `${String(scores.length)} deck${scores.length === 1 ? "" : "s"}`

export function armReport(baseline: Arm, candidate: Arm): string {
  const rows = compareArms(baseline, candidate)
  const tally = (verdict: ArmRow["verdict"]) => rows.filter((row) => row.verdict === verdict).length
  return [
    `${candidate.name} (${decks(candidate)}) against ${baseline.name} (${decks(baseline)}): ${String(tally("better"))} better, ${String(tally("worse"))} worse, ${String(tally("same"))} same.`,
    "",
    `| Metric | ${baseline.name} | ${candidate.name} | Verdict |`,
    "| --- | --- | --- | --- |",
    ...rows.map((row) => `| ${row.label} | ${shown(row.baseline)} | ${shown(row.candidate)} | ${marks[row.verdict]} |`),
  ].join("\n")
}
