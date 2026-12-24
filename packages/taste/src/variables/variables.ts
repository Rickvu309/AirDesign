import {
  type DeckValues,
  resolveVariables,
  type Theme,
  themeVariables,
  type VariableLayer,
  type Variables,
} from "@airdesign/doom"

import compare from "../../files/variables/by-need/compare.json" with { type: "json" }
import explain from "../../files/variables/by-need/explain.json" with { type: "json" }
import plan from "../../files/variables/by-need/plan.json" with { type: "json" }
import prove from "../../files/variables/by-need/prove.json" with { type: "json" }
import show from "../../files/variables/by-need/show.json" with { type: "json" }
import state from "../../files/variables/by-need/state.json" with { type: "json" }
import core from "../../files/variables/core.json" with { type: "json" }
import servedWidths from "../../files/variables/served-widths.json" with { type: "json" }
import renamed from "../../files/variables/renamed.json" with { type: "json" }
import standard from "../../files/variables/formats/standard.json" with { type: "json" }
import wide from "../../files/variables/formats/wide.json" with { type: "json" }
import type { Need } from "./needs.js"
import { fitServes } from "./fit-measure.js"
import { partVariablesByName } from "./part-variables.js"
import { style, baseStyleOf, styleOf, styles } from "./styles.js"

type Size = { readonly w: number; readonly h: number }

export type Format = { readonly name: string; readonly size: Size; readonly variables: VariableLayer }

type FormatName = "wide" | "standard"
type BlockVariables = Readonly<Record<"base" | FormatName, VariableLayer>>

export const blockVariablesByNeed = { compare, explain, plan, prove, show, state } satisfies Record<
  Need,
  BlockVariables
>
const blockVariables = Object.values(blockVariablesByNeed)
const legacyBindings: VariableLayer = Object.fromEntries(
  Object.entries(renamed).map(([old, name]) => [old, `{${name}}`]),
)

export const baseVariables: VariableLayer = Object.assign(
  {},
  core,
  ...Object.values(partVariablesByName),
  ...blockVariables.map(({ base }) => base),
)

const format = (name: FormatName, variables: typeof wide | typeof standard): Format => ({
  name,
  size: { w: variables["layout.slide.w"], h: variables["layout.slide.h"] },
  variables: Object.assign({}, variables, ...blockVariables.map((layers) => layers[name])),
})

export const formats: readonly Format[] = [format("wide", wide), format("standard", standard)]

const offShape = ({ w, h }: Size, { size }: Format) => Math.abs(w / h - size.w / size.h)
const blockExtent = /^(?:layout\.region|sizing)\.\w+\.([wh])$/
const downSlide = ["title.y", "body.y", "body.h", "source.y"].map((name) => `layout.region.${name}`)

function sizedLayers({ w, h }: Size): readonly VariableLayer[] {
  const { size, variables } = formats.toSorted((a, b) => offShape({ w, h }, a) - offShape({ w, h }, b))[0]!
  const own = { "layout.slide.w": w, "layout.slide.h": h }
  if (w === size.w && h === size.h) return [variables, own]
  const margin = Math.round((Number(variables["layout.margin.side"]) * w) / size.w)
  const down = Object.fromEntries(downSlide.map((name) => [name, Math.round((Number(variables[name]) * h) / size.h)]))
  const body = { w: w - 2 * margin, h: down["layout.region.body.h"]! }
  const past = Object.entries({ ...baseVariables, ...variables }).flatMap(([name, value]) => {
    const most = body[blockExtent.exec(name)?.[1] as "w" | "h"]
    return typeof value === "number" && value > most ? [[name, most]] : []
  })
  const sides = { "layout.margin.side": margin, "layout.region.body.w": body.w }
  return [variables, { ...own, ...Object.fromEntries(past), ...down, ...sides }]
}

const fallback = style("neutral")!

const styleBehind = (theme: Theme) => styleOf(theme) ?? baseStyleOf(theme)

export function variableLayersOf(theme: Theme, size: Size, values: DeckValues = {}): readonly VariableLayer[] {
  const found = styleBehind(theme)
  const variant = found?.style.variants.find(({ name }) => name === found.variant)
  return [
    baseVariables,
    ...sizedLayers(size),
    (found?.style ?? fallback).variables,
    variant?.variables ?? {},
    fitServes(theme) ? servedWidths : {},
    themeVariables(theme),
    values,
    legacyBindings,
  ]
}

const resolved = new WeakMap<Theme, Map<string, Variables>>()
const byThemeValue = new Map<string, Variables>()
const maxThemeCache = formats.length * styles.reduce((sum, each) => sum + 1 + each.variants.length, 1)

const withValues = new WeakMap<DeckValues, Map<string, Variables>>()

function ownVariables(theme: Theme, size: Size, values: DeckValues): Variables {
  let byLook = withValues.get(values)
  if (byLook === undefined) withValues.set(values, (byLook = new Map<string, Variables>()))
  const key = `${String(size.w)}x${String(size.h)}\0${JSON.stringify(theme)}`
  const known = byLook.get(key)
  if (known !== undefined) return known
  const made = resolveVariables(variableLayersOf(theme, size, values)).variables
  byLook.set(key, made)
  return made
}

export function variablesOf(theme: Theme, size: Size, values?: DeckValues): Variables {
  if (values !== undefined) return ownVariables(theme, size, values)
  let bySize = resolved.get(theme)
  if (bySize === undefined) resolved.set(theme, (bySize = new Map<string, Variables>()))
  const key = `${String(size.w)}x${String(size.h)}`
  const known = bySize.get(key)
  if (known !== undefined) return known
  const valueKey = `${key}\0${JSON.stringify(theme)}`
  let variables = byThemeValue.get(valueKey)
  if (variables === undefined) {
    variables = resolveVariables(variableLayersOf(theme, size)).variables
    if (byThemeValue.size >= maxThemeCache) {
      const oldest = byThemeValue.keys().next().value
      if (oldest !== undefined) byThemeValue.delete(oldest)
    }
    byThemeValue.set(valueKey, variables)
  }
  bySize.set(key, variables)
  return variables
}
