import { fixedFacts } from "../../tree/index.js"
import { type Ramp, type RampStep, rampSteps } from "../../tree/index.js"

const rules = {
  decimal: fixedFacts.decimalBase,
  precision: fixedFacts.heatScaleFractionDigits,
  half: fixedFacts.halfDecimalBase,
}
const niceFactors = [1, 2, rules.half] as const
const bins = rampSteps.length
const middle = Math.floor(bins / 2)
const furthest = bins - middle - 1

export type HeatScale = {
  readonly ramp: Ramp
  readonly stepOf: (value: number) => RampStep
  readonly ranges: readonly (readonly [low: number, high: number])[]
}

const exact = (value: number) => Number(value.toFixed(rules.precision))
const clamped = (at: number, most: number) => Math.min(most, Math.max(0, at))

function niceAtLeast(rough: number): number {
  const power = rules.decimal ** Math.floor(Math.log10(rough))
  const factor = niceFactors.find((each) => exact(each * power) >= exact(rough)) ?? rules.decimal
  return exact(factor * power)
}

function sequential(low: number, high: number, unit: number): HeatScale {
  let width = niceAtLeast(Math.max(unit, (high - low) / bins))
  let start = Math.floor(exact(low / width)) * width
  while (exact(start + width * bins) < high) {
    width = niceAtLeast(width + width / 2)
    start = Math.floor(exact(low / width)) * width
  }
  const edge = (at: number) => exact(start + at * width)
  return {
    ramp: "sequential",
    stepOf: (value) => rampSteps[clamped(Math.floor(exact((value - start) / width)), bins - 1)]!,
    ranges: rampSteps.map((_, at) => [edge(at), at === bins - 1 ? edge(bins) : exact(edge(at + 1) - unit)] as const),
  }
}

function diverging(low: number, high: number, midpoint: number, unit: number): HeatScale {
  const half = niceAtLeast(Math.max(unit, Math.max(high - midpoint, midpoint - low) / bins))
  const edge = (at: number) => exact(midpoint + (2 * at - bins) * half)
  return {
    ramp: "diverging",
    stepOf: (value) => {
      const away = exact((value - midpoint) / half)
      return rampSteps[middle + Math.sign(away) * clamped(Math.ceil((Math.abs(away) - 1) / 2), furthest)]!
    },
    ranges: rampSteps.map((_, at) =>
      at < middle
        ? ([edge(at), exact(edge(at + 1) - unit)] as const)
        : at > middle
          ? ([exact(edge(at) + unit), edge(at + 1)] as const)
          : ([edge(at), edge(at + 1)] as const),
    ),
  }
}

export function heatScale(values: readonly number[], midpoint: number | null, digits: number): HeatScale {
  const low = Math.min(...values)
  const high = Math.max(...values)
  const unit = rules.decimal ** -digits
  return midpoint === null ? sequential(low, high, unit) : diverging(low, high, midpoint, unit)
}
