import { resolveVariables, type Theme, themeVariables, type VariableLayer, type Variables } from "@airdesign/doom"

import core from "../files/variables/core.json" with { type: "json" }
import renamed from "../files/variables/renamed.json" with { type: "json" }
import standard from "../files/variables/formats/standard.json" with { type: "json" }
import wide from "../files/variables/formats/wide.json" with { type: "json" }
import type { PartTuning } from "./parts/index.js"
import { style, styleMadeFrom, styleOf } from "./styles.js"

type Size = { readonly w: number; readonly h: number }

export type Format = { readonly name: string; readonly size: Size; readonly variables: VariableLayer }

const format = (name: string, variables: typeof wide): Format => ({
  name,
  size: { w: variables["layout.slide.w"], h: variables["layout.slide.h"] },
  variables,
})

export const formats: readonly Format[] = [format("wide", wide), format("standard", standard)]

const formatOf = ({ w, h }: Size) => formats.find(({ size }) => size.w === w && size.h === h) ?? formats[0]!

const fallback = style("neutral")!

const styleBehind = (theme: Theme) => styleOf(theme) ?? styleMadeFrom(theme)

export function variableLayersOf(theme: Theme, size: Size): readonly VariableLayer[] {
  const found = styleBehind(theme)
  const variant = found?.style.variants.find(({ name }) => name === found.variant)
  return [
    core,
    formatOf(size).variables,
    (found?.style ?? fallback).variables,
    variant?.variables ?? {},
    themeVariables(theme),
  ]
}

export function partTuningOf(theme: Theme): PartTuning {
  return (styleBehind(theme)?.style ?? fallback).parts
}

const resolved = new WeakMap<Theme, Map<string, Variables>>()

export function variablesOf(theme: Theme, size: Size): Variables {
  const bySize = resolved.get(theme) ?? new Map<string, Variables>()
  resolved.set(theme, bySize)
  const key = `${String(size.w)}x${String(size.h)}`
  const known = bySize.get(key)
  if (known !== undefined) return known
  const { variables } = resolveVariables(variableLayersOf(theme, size), renamed)
  bySize.set(key, variables)
  return variables
}
