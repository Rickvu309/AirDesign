import { resolveVariables, type Theme, themeVariables, type VariableLayer, type Variables } from "@airdesign/doom"

import compare from "../files/variables/by-need/compare.json" with { type: "json" }
import explain from "../files/variables/by-need/explain.json" with { type: "json" }
import plan from "../files/variables/by-need/plan.json" with { type: "json" }
import prove from "../files/variables/by-need/prove.json" with { type: "json" }
import show from "../files/variables/by-need/show.json" with { type: "json" }
import state from "../files/variables/by-need/state.json" with { type: "json" }
import core from "../files/variables/core.json" with { type: "json" }
import renamed from "../files/variables/renamed.json" with { type: "json" }
import standard from "../files/variables/formats/standard.json" with { type: "json" }
import wide from "../files/variables/formats/wide.json" with { type: "json" }
import type { Need } from "./blocks/needs.js"
import { partVariablesByName } from "./part-variables.js"
import { style, styleMadeFrom, styleOf } from "./styles.js"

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

const formatOf = ({ w, h }: Size) => formats.find(({ size }) => size.w === w && size.h === h) ?? formats[0]!

const fallback = style("neutral")!

const styleBehind = (theme: Theme) => styleOf(theme) ?? styleMadeFrom(theme)

export function variableLayersOf(theme: Theme, size: Size): readonly VariableLayer[] {
  const found = styleBehind(theme)
  const variant = found?.style.variants.find(({ name }) => name === found.variant)
  return [
    baseVariables,
    formatOf(size).variables,
    (found?.style ?? fallback).variables,
    variant?.variables ?? {},
    themeVariables(theme),
    legacyBindings,
  ]
}

const resolved = new WeakMap<Theme, Map<string, Variables>>()
const latest = new Map<string, { readonly theme: string; readonly variables: Variables }>()

export function variablesOf(theme: Theme, size: Size): Variables {
  const bySize = resolved.get(theme) ?? new Map<string, Variables>()
  resolved.set(theme, bySize)
  const key = `${String(size.w)}x${String(size.h)}`
  const known = bySize.get(key)
  if (known !== undefined) return known
  const value = JSON.stringify(theme)
  const last = latest.get(key)
  const variables = last?.theme === value ? last.variables : resolveVariables(variableLayersOf(theme, size)).variables
  latest.set(key, { theme: value, variables })
  bySize.set(key, variables)
  return variables
}
