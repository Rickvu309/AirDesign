import { namedColor, readColor } from "./color.js"
import { type Color, colorVars, effectStyleNames, readEffectList } from "./paint.js"
import { type Reader, Reject, finite, integer, list, literal, object, words } from "./read-kit.js"
import { textStyleNames } from "./text.js"
import type { Theme } from "./theme.js"

type Kind =
  | "color"
  | "fontFamily"
  | "number"
  | "fontWeight"
  | "textStyle"
  | "strokeStyle"
  | "shadow"
  | "fraction"
  | "numbers"

export type VariableScope =
  | "fill"
  | "stroke"
  | "text"
  | "effect"
  | "fontFamily"
  | "fontSize"
  | "fontWeight"
  | "lineHeight"
  | "letterSpacing"
  | "textStyle"
  | "gap"
  | "padding"
  | "position"
  | "width"
  | "height"
  | "radius"
  | "strokeWidth"
  | "dash"
  | "opacity"
  | "gradientStop"
  | "chart"

export type VariableCategory = {
  readonly name: string
  readonly groups: readonly string[]
  readonly kinds: readonly Kind[]
  readonly scopes: readonly VariableScope[]
}

export const variableCategories: readonly VariableCategory[] = [
  { name: "color", groups: ["color"], kinds: ["color"], scopes: ["fill", "stroke", "text", "effect"] },
  { name: "fontFamily", groups: ["font"], kinds: ["fontFamily"], scopes: ["fontFamily"] },
  { name: "fontSize", groups: ["size"], kinds: ["number"], scopes: ["fontSize"] },
  { name: "fontWeight", groups: ["weight"], kinds: ["fontWeight"], scopes: ["fontWeight"] },
  { name: "lineHeight", groups: ["leading"], kinds: ["number"], scopes: ["lineHeight"] },
  { name: "letterSpacing", groups: ["tracking"], kinds: ["number"], scopes: ["letterSpacing"] },
  { name: "textStyle", groups: ["text"], kinds: ["textStyle"], scopes: ["textStyle"] },
  { name: "spacing", groups: ["space", "gap", "inset"], kinds: ["number"], scopes: ["gap", "padding", "position"] },
  { name: "sizing", groups: ["sizing"], kinds: ["number"], scopes: ["width", "height"] },
  { name: "layout", groups: ["layout"], kinds: ["number"], scopes: ["position", "width", "height"] },
  { name: "radius", groups: ["radius"], kinds: ["number"], scopes: ["radius"] },
  { name: "strokeWidth", groups: ["stroke"], kinds: ["number"], scopes: ["strokeWidth"] },
  { name: "strokeStyle", groups: ["line"], kinds: ["strokeStyle"], scopes: ["dash"] },
  { name: "shadow", groups: ["shadow"], kinds: ["shadow"], scopes: ["effect"] },
  { name: "opacity", groups: ["opacity"], kinds: ["fraction"], scopes: ["opacity"] },
  { name: "chart", groups: ["chart"], kinds: ["number", "numbers"], scopes: ["chart"] },
  { name: "blur", groups: ["blur"], kinds: ["number"], scopes: ["effect"] },
  {
    name: "part",
    groups: ["part"],
    kinds: ["number", "color"],
    scopes: [
      "fill",
      "stroke",
      "text",
      "fontSize",
      "gap",
      "padding",
      "position",
      "width",
      "height",
      "radius",
      "strokeWidth",
      "opacity",
      "gradientStop",
    ],
  },
]

export type VariableValue = string | number | readonly number[] | Readonly<Record<string, unknown>> | readonly unknown[]
export type Variables = Readonly<Record<string, VariableValue>>
export type VariableLayer = Readonly<Record<string, unknown>>

const colorWord: Reader<string> = (raw) => {
  if (typeof raw === "string" && (namedColor(raw) !== undefined || /^#[0-9a-f]{6}$/i.test(raw))) return raw
  throw new Reject("shape")
}

const kindReaders: Readonly<Record<Kind, Reader<unknown>>> = {
  color: colorWord,
  fontFamily: words(100, 1),
  number: finite(-100_000, 100_000),
  fontWeight: integer(100, 900),
  textStyle: object({
    fontFamily: words(100, 1),
    fontSize: finite(1, 2_000),
    fontWeight: integer(100, 900),
    lineHeight: finite(0.5, 5),
    letterSpacing: finite(-1, 1),
  }),
  strokeStyle: literal(["solid", "dash", "dot"]),
  shadow: readEffectList,
  fraction: finite(0, 1),
  numbers: list(finite(-100_000, 100_000), 32, 1),
}

export const oldVariableNames: Readonly<Record<string, string>> = Object.fromEntries([
  ...colorVars.map((name) => [name, `color.palette.${name}`]),
  ...textStyleNames.map((name) => [name, `text.${name}`]),
  ...effectStyleNames.map((name) => [name, `shadow.${name}`]),
])

export function categoryOf(name: string): VariableCategory | undefined {
  const group = name.split(".")[0]
  return variableCategories.find((category) => category.groups.some((each) => each === group))
}

type FieldScopes = { readonly [key: string]: VariableScope | FieldScopes }

const bandScope: FieldScopes = { share: "chart", max: "chart" }

const fieldScopes: FieldScopes = {
  layout: { gap: "gap", rankGap: "gap", padding: "padding", columns: { fr: "width" }, x: bandScope, y: bandScope },
  text: {
    padding: "padding",
    paras: { spaceAfter: "gap" },
    spans: { color: "text", size: "fontSize", font: "fontFamily" },
  },
  box: { x: "position", y: "position", w: "width", h: "height" },
  sizing: { minW: "width", maxW: "width", minH: "height", maxH: "height" },
  radius: "radius",
  opacity: "opacity",
  fills: { opacity: "opacity", color: "fill", stops: { at: "gradientStop" } },
  strokes: { opacity: "opacity", color: "stroke", stops: { at: "gradientStop" } },
  stroke: { weight: "strokeWidth", sides: "strokeWidth", dash: "dash" },
  geometry: { gap: "gap" },
}

function scopeOfField(
  field: readonly string[],
  scopes: FieldScopes | VariableScope = fieldScopes,
): VariableScope | undefined {
  if (typeof scopes === "string") return scopes
  const [first, ...rest] = field
  if (first !== undefined && /^[0-9]+$/.test(first)) return scopeOfField(rest, scopes)
  const inner = first !== undefined && Object.hasOwn(scopes, first) ? scopes[first] : undefined
  return inner === undefined ? undefined : scopeOfField(rest, inner)
}

export type Misbinding = {
  readonly scopes: readonly VariableScope[]
  readonly scope: VariableScope | undefined
}

export function misbinding(name: string, field: readonly string[]): Misbinding | undefined {
  const scopes = categoryOf(oldVariableNames[name] ?? name)?.scopes ?? []
  const scope = scopeOfField(field)
  return scope !== undefined && scopes.includes(scope) ? undefined : { scopes, scope }
}

const themeScopes: ReadonlySet<VariableScope | undefined> = new Set(["fill", "stroke", "text", "effect"])
const colourField = (field: string) => themeScopes.has(scopeOfField(field.split(".")))
const partSetting = (name: string) => categoryOf(name)?.name === "part"

export const bindable = (name: string, field: string): boolean =>
  misbinding(name, field.split(".")) === undefined && (!colourField(field) || partSetting(name))

export function boundValue(variables: Variables, name: string, field: string): unknown {
  const value = variables[name]
  return colourField(field) && typeof value === "string" ? (namedColor(value) ?? readColor(value)) : value
}

export const bindingGroups = (field: string): readonly string[] => {
  const scope = scopeOfField(field.split("."))
  return variableCategories.flatMap((category) =>
    scope !== undefined && category.scopes.includes(scope) ? category.groups.map((group) => `{${group}.*}`) : [],
  )
}

const aliasOf = (value: unknown) =>
  typeof value === "string" && /^\{[^{}]+\}$/.test(value) ? value.slice(1, -1) : undefined

const fitsKind = (value: unknown, kinds: readonly Kind[]) =>
  kinds.some((kind) => {
    try {
      kindReaders[kind](value)
      return true
    } catch (thrown) {
      if (thrown instanceof Reject) return false
      throw thrown
    }
  })

export function resolveVariables(
  layers: readonly VariableLayer[],
  renamed: Readonly<Record<string, string>> = {},
): {
  readonly variables: Variables
  readonly problems: readonly string[]
} {
  const given: Record<string, unknown> = Object.assign({}, ...layers)
  const forwards: Readonly<Record<string, string>> = { ...oldVariableNames, ...renamed }
  const resolved: Record<string, VariableValue> = {}
  const problems: string[] = []

  const valueOf = (raw: unknown, trail: readonly string[]): unknown => {
    const alias = aliasOf(raw)
    if (alias !== undefined) return nameOf(forwards[alias] ?? alias, trail)
    if (Array.isArray(raw)) return raw.map((each) => valueOf(each, trail))
    if (typeof raw === "object" && raw !== null)
      return Object.fromEntries(Object.entries(raw).map(([key, each]) => [key, valueOf(each, trail)]))
    return raw
  }
  const nameOf = (name: string, trail: readonly string[]): unknown => {
    if (name in resolved) return resolved[name]
    if (trail.includes(name)) throw new Error(`refers to itself: ${[...trail, name].join(" -> ")}`)
    if (!(name in given)) throw new Error(`refers to ${name}, which is not defined`)
    const value = valueOf(given[name], [...trail, name])
    const category = categoryOf(name)
    if (category === undefined) throw new Error(`${name} belongs to no category`)
    if (!fitsKind(value, category.kinds)) throw new Error(`${name} is not a ${category.kinds.join(" or ")}`)
    resolved[name] = value as VariableValue
    return value
  }

  for (const name of Object.keys(given)) {
    try {
      nameOf(name, [])
    } catch (thrown) {
      if (!(thrown instanceof Error)) throw thrown
      problems.push(`${name}: ${thrown.message}`)
    }
  }
  for (const [old, now] of Object.entries(forwards)) if (now in resolved) resolved[old] = resolved[now]!
  return { variables: resolved, problems }
}

export function numberVariable(variables: Variables, name: string): number {
  const value = variables[name]
  if (typeof value !== "number") throw new Error(`${name} is not a number variable`)
  return value
}

export function colorVariable(variables: Variables, name: string): Color {
  const value = variables[name]
  const color = typeof value === "string" ? (namedColor(value) ?? readColor(value)) : undefined
  if (color === undefined) throw new Error(`${name} is not a colour variable`)
  return color
}

const emOf = (px: number, size: number) => Math.round((px / size) * 10_000) / 10_000

export function themeVariables(theme: Theme): VariableLayer {
  return {
    ...Object.fromEntries(colorVars.map((name) => [`color.palette.${name}`, theme.colors[name]])),
    "font.heading": theme.fonts.heading,
    "font.body": theme.fonts.body,
    ...Object.fromEntries(
      textStyleNames.flatMap((name) => {
        const style = theme.textStyles[name]
        return [
          [`leading.${name}`, style.lineHeight],
          [`tracking.${name}`, emOf(style.tracking, style.size)],
          [
            `text.${name}`,
            {
              fontFamily: `{font.${style.font}}`,
              fontSize: style.size,
              fontWeight: style.weight,
              lineHeight: `{leading.${name}}`,
              letterSpacing: `{tracking.${name}}`,
            },
          ],
        ]
      }),
    ),
    ...Object.fromEntries(effectStyleNames.map((name) => [`shadow.${name}`, theme.effectStyles[name]])),
  }
}
