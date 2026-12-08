import fs from "node:fs"
import type { Mix } from "./operations.js"

export type Trace = {
  readonly mix: Mix
  readonly steps: number
  readonly actors: readonly string[]
  readonly draws: readonly number[]
}

export type Fault = { readonly rule: string; readonly kind?: string; readonly field?: string }

export type FixedTrace = Fault & { readonly id: string; readonly says: string; readonly trace: Trace }

export type TrackedFault = FixedTrace & { readonly step: number }

export const faultsFile = "tests/storm/faults.json"

const saved = JSON.parse(fs.readFileSync(new URL("faults.json", import.meta.url), "utf8")) as {
  readonly tracked: readonly TrackedFault[]
  readonly fixed: readonly FixedTrace[]
}

export const trackedFaults = saved.tracked

export const fixedTraces = saved.fixed

export const sameFinding = (entry: TrackedFault, finding: Fault & { readonly step: number }) =>
  entry.rule === finding.rule &&
  (entry.kind ?? "") === (finding.kind ?? "") &&
  (entry.field ?? "") === (finding.field ?? "") &&
  entry.step === finding.step

export const faultName = ({ rule, kind, field, step }: TrackedFault) =>
  `${rule}${kind === undefined ? "" : `/${kind}`}${field === undefined ? "" : ` on ${field}`} at step ${String(step)}`
