import {
  type DeckValues,
  type ProductSize,
  resolveVariables,
  type Theme,
  themeVariables,
  type VariableLayer,
  type Variables,
} from "@airdesign/doom"

import servedWidths from "../../files/variables/served-widths.json" with { type: "json" }
import renamed from "../../files/variables/renamed.json" with { type: "json" }
import { fitServes } from "./fit-measure.js"
import { baseVariables, type Format, heldInBody, productFormats } from "./formats/index.js"
import { style, baseStyleOf, styleOf, styles } from "./styles.js"

type Size = { readonly w: number; readonly h: number }

const legacyBindings: VariableLayer = Object.fromEntries(
  Object.entries(renamed).map(([old, name]) => [old, `{${name}}`]),
)

const offShape = ({ w, h }: Size, { size }: Format) => Math.abs(w / h - size.w / size.h)
const downSlide = ["title.y", "body.y", "body.h", "source.y"].map((name) => `layout.region.${name}`)

function sizedLayers({ w, h, product }: ProductSize): readonly VariableLayer[] {
  const { size, variables } = productFormats[product].toSorted(
    (a, b) => offShape({ w, h }, a) - offShape({ w, h }, b),
  )[0]!
  const own = { "layout.slide.w": w, "layout.slide.h": h }
  if (w === size.w && h === size.h) return [variables, own]
  const margin = Math.round((Number(variables["layout.margin.side"]) * w) / size.w)
  const down = Object.fromEntries(downSlide.map((name) => [name, Math.round((Number(variables[name]) * h) / size.h)]))
  const body = { w: w - 2 * margin, h: down["layout.region.body.h"]! }
  const sides = { "layout.margin.side": margin, "layout.region.body.w": body.w }
  return [variables, { ...own, ...heldInBody(variables, body), ...down, ...sides }]
}

const fallback = style("neutral")!

const styleBehind = (theme: Theme) => styleOf(theme) ?? baseStyleOf(theme)

export function variableLayersOf(theme: Theme, size: ProductSize, values: DeckValues = {}): readonly VariableLayer[] {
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
const maxThemeCache =
  Object.values(productFormats).flat().length * styles.reduce((sum, each) => sum + 1 + each.variants.length, 1)

const sizeKey = ({ w, h, product }: ProductSize) => `${product} ${String(w)}x${String(h)}`

const withValues = new WeakMap<DeckValues, Map<string, Variables>>()

function ownVariables(theme: Theme, size: ProductSize, values: DeckValues): Variables {
  let byLook = withValues.get(values)
  if (byLook === undefined) withValues.set(values, (byLook = new Map<string, Variables>()))
  const key = `${sizeKey(size)}\0${JSON.stringify(theme)}`
  const known = byLook.get(key)
  if (known !== undefined) return known
  const made = resolveVariables(variableLayersOf(theme, size, values)).variables
  byLook.set(key, made)
  return made
}

export function variablesOf(theme: Theme, size: ProductSize, values?: DeckValues): Variables {
  if (values !== undefined) return ownVariables(theme, size, values)
  let bySize = resolved.get(theme)
  if (bySize === undefined) resolved.set(theme, (bySize = new Map<string, Variables>()))
  const key = sizeKey(size)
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
