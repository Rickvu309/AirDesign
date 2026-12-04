import { bytesOf, limits } from "@airdesign/doom"

import { counts, filled, plotLimit, plottable, type Property } from "./block-props.js"

type Count = { readonly min: number; readonly max: number }

export type Plotted = readonly [name: string, x: number | null, y: number | null]

const named = filled("")
const fields = counts({ plotted: 3, sized: 4 })
const measured = (value: unknown) => value === null || plottable(value)

export function plotted(fallback: readonly Plotted[], { min, max }: Count): Property<readonly Plotted[]> {
  const isItem = (each: unknown): each is Plotted =>
    Array.isArray(each) &&
    each.length === fields.plotted &&
    named.accepts(each[0]) &&
    measured(each[1]) &&
    measured(each[2])
  return {
    type: `a list of ${String(min)} to ${String(max)} [name, x, y] items with different names, x and y numbers or null when unknown${plotLimit}`,
    default: fallback,
    accepts: (given): given is readonly Plotted[] =>
      Array.isArray(given) &&
      given.length >= min &&
      given.length <= max &&
      given.every(isItem) &&
      new Set(given.map(([name]: Plotted) => name)).size === given.length &&
      bytesOf(JSON.stringify(given)) <= limits.valueBytes,
  }
}

export type Sized = readonly [name: string, x: number | null, y: number | null, size: number | null]

export function sized(fallback: readonly Sized[], { min, max }: Count): Property<readonly Sized[]> {
  const isItem = (each: unknown): each is Sized =>
    Array.isArray(each) && each.length === fields.sized && named.accepts(each[0]) && each.slice(1).every(measured)
  return {
    type: `a list of ${String(min)} to ${String(max)} [name, x, y, size] items with different names, numbers or null when unknown${plotLimit}`,
    default: fallback,
    accepts: (given): given is readonly Sized[] =>
      Array.isArray(given) &&
      given.length >= min &&
      given.length <= max &&
      given.every(isItem) &&
      new Set(given.map(([name]: Sized) => name)).size === given.length &&
      bytesOf(JSON.stringify(given)) <= limits.valueBytes,
  }
}
