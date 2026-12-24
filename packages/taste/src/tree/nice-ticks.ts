import core from "../../files/variables/core.json" with { type: "json" }
import { decimalPlaces } from "./decimal-places.js"
import { fixedFacts } from "./fixed-facts.js"

const niceSteps = [
  core["chart.axis.tickStep.one"],
  core["chart.axis.tickStep.two"],
  core["chart.axis.tickStep.twoAndHalf"],
  core["chart.axis.tickStep.five"],
  core["chart.axis.tickStep.ten"],
]
const intervals = core["chart.axis.tickIntervals"]
const decimal = fixedFacts.decimalBase

export type Ticks = {
  readonly low: number
  readonly high: number
  readonly at: readonly number[]
  readonly printed: readonly string[]
}

export function niceTickStep(span: number): number {
  const rough = span / intervals || span
  const power = decimal ** Math.floor(Math.log10(rough))
  if (power === 0) return rough
  return (niceSteps.find((each) => each * power >= rough) ?? decimal) * power
}

export const tickKey = (at: number) => String(Number(at.toPrecision(fixedFacts.decimalSignificantDigits)))

export function niceTicks(values: readonly number[], includeZero = true): Ticks {
  const extent = includeZero || values.length === 0 ? [0, ...values] : values
  const least = Math.min(...extent)
  const most = Math.max(...extent)
  const step = niceTickStep(most - least || 1)
  const low = Math.floor(least / step) * step
  const high = Math.max(Math.ceil(most / step) * step, low + step)
  const at = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step)
  const places = decimalPlaces(step)
  return { low, high, at, printed: at.map((tick) => (tick < 0 ? "−" : "") + Math.abs(tick).toFixed(places)) }
}
