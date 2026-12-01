const niceSteps = [1, 2, 2.5, 5, 10] as const
const intervals = 4
const decimal = 10
const precision = 6

export type Ticks = {
  readonly low: number
  readonly high: number
  readonly at: readonly number[]
  readonly printed: readonly string[]
}

export function niceTicks(values: readonly number[], includeZero = true): Ticks {
  const least = includeZero ? Math.min(0, ...values) : Math.min(...values)
  const most = includeZero ? Math.max(0, ...values) : Math.max(...values)
  const rough = (most - least || 1) / intervals
  const power = decimal ** Math.floor(Math.log10(rough))
  const step = (niceSteps.find((each) => each * power >= rough) ?? decimal) * power
  const low = Math.floor(least / step) * step
  const high = Math.max(Math.ceil(most / step) * step, low + step)
  const at = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step)
  const places = (String(Number(step.toPrecision(precision))).split(".")[1] ?? "").length
  return { low, high, at, printed: at.map((tick) => (tick < 0 ? "−" : "") + Math.abs(tick).toFixed(places)) }
}
