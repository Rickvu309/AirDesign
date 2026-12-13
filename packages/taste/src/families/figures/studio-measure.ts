import { BlockPropertyError, counts, quote } from "../../tree/index.js"
import type { Flat, Point } from "./camera.js"
import { figureFacts as f } from "./facts.js"
import { number, place } from "./scene.js"
import { exact, fail, isRecord, listed } from "./scene-read.js"

const measureCaps = counts({ dimensions: 8, value: 1_000_000, decimals: 1000, turn: 360 })

const symbols = { diameter: "Ø", radius: "R" } as const
const unitRule = /^[\p{L}°"']{1,4}$/u

type Spot = { readonly on: string; readonly at: Point }
export type Dimension = {
  readonly text: string
  readonly angle: boolean
  readonly spots: readonly Spot[]
  readonly offset?: number
}
export type Measure = Omit<Dimension, "spots"> & { readonly points: readonly Flat[] }

const within = <T>(field: string, read: () => T): T => {
  try {
    return read()
  } catch (error) {
    if (error instanceof BlockPropertyError) throw new BlockPropertyError(field, error.message)
    throw error
  }
}

function spotOf(raw: unknown, where: string, names: readonly string[]): Spot {
  if (!isRecord(raw)) return fail("studio", `${where} is { on: a part's name, at: [x, y, z] on that part }`)
  exact(raw, "studio", ["on", "at"], `${where} takes on and at`)
  if (typeof raw.on !== "string" || !names.includes(raw.on))
    return fail("studio", `${where} on names a part; ${quote(String(raw.on))} is not one of the parts`)
  const at = raw.at === undefined ? ([0, 0, 0] as const) : within("studio", () => place(raw.at, `${where} at`))
  return { on: raw.on, at }
}

export function readDimensions(raw: unknown, names: readonly string[]): readonly Dimension[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > measureCaps.dimensions)
    return fail(
      "studio",
      `dimensions is a list of up to ${String(measureCaps.dimensions)} { from, to, value, unit }, each end { on: a part's name, at: [x, y, z] }`,
    )
  return raw.map((item: unknown, at): Dimension => {
    const label = `dimension ${String(at + 1)}`
    if (!isRecord(item)) return fail("studio", `${label} is { from, to, value, unit }`)
    exact(
      item,
      "studio",
      ["from", "to", "vertex", "value", "unit", "symbol", "offset"],
      `${label} takes from, to, vertex, value, unit, symbol and offset`,
    )
    const angle = item.vertex !== undefined
    const spots = [
      ...(angle ? [spotOf(item.vertex, `${label} vertex`, names)] : []),
      spotOf(item.from, `${label} from`, names),
      spotOf(item.to, `${label} to`, names),
    ]
    const value = within("studio", () =>
      number(0, angle ? measureCaps.turn : measureCaps.value)(item.value, `${label} value`),
    )
    const unit = item.unit ?? (angle ? "°" : undefined)
    if (unit !== undefined && (typeof unit !== "string" || !unitRule.test(unit)))
      return fail("studio", `${label} unit is 1 to 4 letters such as mm, in or °`)
    if (item.symbol !== undefined && (angle || typeof item.symbol !== "string" || !Object.hasOwn(symbols, item.symbol)))
      return fail("studio", `${label} symbol is ${listed(Object.keys(symbols))}, for a length only`)
    const offset =
      item.offset === undefined
        ? undefined
        : within("studio", () => number(-f.reach, f.reach)(item.offset, `${label} offset`))
    const shown = String(Math.round(value * measureCaps.decimals) / measureCaps.decimals)
    const symbol = item.symbol === undefined ? "" : symbols[item.symbol as keyof typeof symbols]
    const text = symbol + shown + (unit === undefined ? "" : unit === "°" ? unit : ` ${unit}`)
    return { text, angle, spots, ...(offset === undefined ? {} : { offset }) }
  })
}
