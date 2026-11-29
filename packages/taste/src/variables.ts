import { resolveVariables, type Theme, themeVariables, type VariableLayer, type Variables } from "@airdesign/doom"

import core from "../files/variables/core.json" with { type: "json" }
import renamed from "../files/variables/renamed.json" with { type: "json" }
import standard from "../files/variables/formats/standard.json" with { type: "json" }
import wide from "../files/variables/formats/wide.json" with { type: "json" }
import { style, styleOf } from "./styles.js"

export type Format = { readonly name: string; readonly variables: VariableLayer }
export const formats: readonly Format[] = [
  { name: "wide", variables: wide },
  { name: "standard", variables: standard },
]

type Size = { readonly w: number; readonly h: number }

const formatOf = ({ w, h }: Size) =>
  formats.find(({ variables }) => variables["layout.slide.w"] === w && variables["layout.slide.h"] === h) ?? formats[0]!

const fallback = style("neutral")!

export function variableLayersOf(theme: Theme, size: Size): readonly VariableLayer[] {
  const found = styleOf(theme)
  const variant = found?.style.variants.find(({ name }) => name === found.variant)
  return [
    core,
    formatOf(size).variables,
    (found?.style ?? fallback).variables,
    variant?.variables ?? {},
    themeVariables(theme),
  ]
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
