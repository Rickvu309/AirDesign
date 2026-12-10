import {
  categoryOf,
  type Effect,
  type Hex,
  namedColor,
  oldVariableNames,
  resolveColor,
  resolveVariables,
  type Theme,
  type VariableLayer,
} from "@airdesign/doom"

import { variableLayersOf } from "./variables/index.js"
import { quote } from "./tree/index.js"

export type TokenTree = { readonly [key: string]: unknown }
type Fields = Readonly<Record<string, unknown>>
type Size = { readonly w: number; readonly h: number }

const vendor = "app.airdesign"

const typeOfCategory: Readonly<Record<string, string>> = {
  color: "color",
  fontFamily: "fontFamily",
  fontSize: "dimension",
  fontWeight: "fontWeight",
  lineHeight: "number",
  letterSpacing: "dimension",
  textStyle: "typography",
  spacing: "dimension",
  sizing: "dimension",
  layout: "dimension",
  radius: "dimension",
  strokeWidth: "dimension",
  strokeStyle: "strokeStyle",
  shadow: "shadow",
  opacity: "number",
  chart: "number",
  blur: "dimension",
}
const counts = new Set(["layout.grid.columns"])
const typeOf = (name: string) => (counts.has(name) ? "number" : typeOfCategory[categoryOf(name)?.name ?? ""])

const typographyTypes: Readonly<Record<string, string>> = {
  fontFamily: "fontFamily",
  fontSize: "dimension",
  fontWeight: "fontWeight",
  lineHeight: "number",
  letterSpacing: "dimension",
}

const strokeStyles: Readonly<Record<string, string>> = { solid: "solid", dash: "dashed", dot: "dotted" }

const fontWeights: Readonly<Record<string, number>> = {
  thin: 100,
  hairline: 100,
  "extra-light": 200,
  "ultra-light": 200,
  light: 300,
  normal: 400,
  regular: 400,
  book: 400,
  medium: 500,
  "semi-bold": 600,
  "demi-bold": 600,
  bold: 700,
  "extra-bold": 800,
  "ultra-bold": 800,
  black: 900,
  heavy: 900,
}

const aliasOf = (raw: unknown) =>
  typeof raw === "string" && /^\{[^{}]+\}$/.test(raw) ? raw.slice(1, -1).replace(/\.\$root$/, "") : undefined

const rounded = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places

const px = (value: number) => ({ value, unit: "px" })

const colorValue = (hex: Hex, alpha?: number) => ({
  colorSpace: "srgb",
  components: [1, 3, 5].map((at) => rounded(parseInt(hex.slice(at, at + 2), 16) / 255, 4)),
  ...(alpha === undefined ? {} : { alpha }),
  hex,
})

export function tokensOf(theme: Theme, size: Size): TokenTree {
  const layers = variableLayersOf(theme, size)
  const given: Fields = Object.assign({}, ...layers)
  const { variables } = resolveVariables(layers)
  const names = Object.keys(variables).filter((name) => !(name in oldVariableNames))
  const groups = new Set(names.flatMap((name) => name.split(".").map((_, at, parts) => parts.slice(0, at).join("."))))
  const pathOf = (name: string) => (groups.has(name) ? `${name}.$root` : name)
  const reference = (alias: string) => `{${pathOf(oldVariableNames[alias] ?? alias)}}`
  const tokenType = (name: string): string | undefined => {
    const type = typeOf(name)
    if (type !== undefined) return type
    const alias = aliasOf(given[name])
    if (alias !== undefined) return tokenType(oldVariableNames[alias] ?? alias)
    if (categoryOf(name)?.name === "part") return typeof variables[name] === "number" ? "number" : "color"
    return undefined
  }

  const em = (value: number, fontSize: number) => ({
    $value: px(rounded(value * fontSize, 2)),
    $extensions: { [vendor]: { em: value } },
  })
  const write = (
    type: string,
    raw: unknown,
    name: string,
  ): { readonly $value: unknown; readonly $extensions?: Fields } => {
    const alias = aliasOf(raw)
    if (alias !== undefined) return { $value: reference(alias) }
    if (type === "color") {
      const named = namedColor(raw as string)
      if (named === undefined) return { $value: colorValue(raw as Hex) }
      return {
        $value: reference(`color.palette.${named.var}`),
        ...(named.tint === undefined ? {} : { $extensions: { [vendor]: { tint: named.tint } } }),
      }
    }
    if (type === "dimension" && categoryOf(name)?.name === "letterSpacing")
      return em(raw as number, (variables[`text.${name.split(".").slice(1).join(".")}`] as Fields).fontSize as number)
    if (type === "dimension") return { $value: px(raw as number) }
    if (type === "strokeStyle") return { $value: strokeStyles[raw as string] }
    if (type === "typography") {
      const fontSize = (variables[name] as Fields).fontSize as number
      return {
        $value: Object.fromEntries(
          Object.entries(raw as Fields).map(([field, value]) => [
            field,
            field === "letterSpacing" && aliasOf(value) === undefined
              ? em(value as number, fontSize).$value
              : write(typographyTypes[field]!, value, name).$value,
          ]),
        ),
      }
    }
    if (type === "shadow")
      return {
        $value: (raw as readonly Effect[]).flatMap((effect) =>
          effect.kind === "dropShadow" || effect.kind === "innerShadow"
            ? [
                {
                  color: colorValue(resolveColor(effect.color, theme), effect.opacity ?? 1),
                  offsetX: px(effect.x),
                  offsetY: px(effect.y),
                  blur: px(effect.blur),
                  spread: px(effect.spread),
                  inset: effect.kind === "innerShadow",
                },
              ]
            : [],
        ),
        $extensions: { [vendor]: { effects: raw } },
      }
    return { $value: raw }
  }

  const tree: Record<string, unknown> = {}
  const untyped: Record<string, unknown> = {}
  for (const name of names) {
    const raw = given[name]
    const alias = aliasOf(raw)
    const source = alias === undefined ? name : (oldVariableNames[alias] ?? alias)
    const type = tokenType(source)
    if (type === undefined || (type === "number" && Array.isArray(raw))) {
      untyped[name] = raw
      continue
    }
    const keys = pathOf(name).split(".")
    const group = keys.slice(0, -1).reduce<Record<string, unknown>>((node, key) => {
      node[key] ??= {}
      return node[key] as Record<string, unknown>
    }, tree)
    group[keys.at(-1)!] = { $type: type, ...write(type, raw, name) }
  }
  return Object.keys(untyped).length === 0 ? tree : { ...tree, $extensions: { [vendor]: untyped } }
}

class Refusal extends Error {}
const refuse = (why: string): never => {
  throw new Refusal(why)
}

const fieldsOf = (raw: unknown, what: string): Fields =>
  typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Fields) : refuse(`${what} is not an object`)

const numberOf = (raw: unknown): number =>
  typeof raw === "number" ? raw : refuse(`${JSON.stringify(raw)} is not a number`)

const pxOf = (raw: unknown): number => {
  const { value, unit } = fieldsOf(raw, "a dimension")
  return unit === "px" ? numberOf(value) : refuse(`unit ${String(unit)} is not read, only px`)
}

const hexOf = (raw: unknown): { readonly hex: Hex; readonly alpha: number } => {
  const { colorSpace, components, alpha = 1, hex } = fieldsOf(raw, "a colour")
  if (typeof hex === "string" && /^#[0-9a-f]{6}$/i.test(hex))
    return { hex: hex.toLowerCase() as Hex, alpha: numberOf(alpha) }
  if (colorSpace !== "srgb") return refuse(`colour space ${String(colorSpace)} without a hex is not read`)
  if (!Array.isArray(components) || components.length !== 3) return refuse("an srgb colour needs three components")
  const channels = components.map((part) => Math.round(Math.min(1, Math.max(0, numberOf(part))) * 255))
  return { hex: `#${channels.map((part) => part.toString(16).padStart(2, "0")).join("")}`, alpha: numberOf(alpha) }
}

const paletteWord = (alias: string, tint: unknown) => {
  if (!alias.startsWith("color.palette.")) return undefined
  const step =
    typeof tint === "number" && tint !== 0 ? `${tint > 0 ? "+" : "-"}${String(Math.round(Math.abs(tint) * 100))}` : ""
  const word = `${alias.slice("color.palette.".length)}${step}`
  return namedColor(word) === undefined ? undefined : word
}

const extensionOf = (fields: Fields) =>
  fieldsOf(fieldsOf(fields.$extensions ?? {}, "$extensions")[vendor] ?? {}, vendor)

export function tokenLayerOf(tree: unknown): { readonly layer: VariableLayer; readonly problems: readonly string[] } {
  const layer: Record<string, unknown> = {}
  const problems: string[] = []

  const read = (type: string | undefined, raw: unknown, name: string, extension: Fields): unknown => {
    const alias = aliasOf(raw)
    if (alias !== undefined) {
      const word = paletteWord(alias, extension.tint)
      if (word !== undefined) return word
      return extension.tint === undefined ? `{${alias}}` : refuse(`a tint needs a palette colour, not {${alias}}`)
    }
    if (type === undefined) return refuse("has no $type")
    if (type === "color") {
      const { hex, alpha } = hexOf(raw)
      return alpha === 1 ? hex : refuse("is see-through; AirDesign colours are opaque")
    }
    if (type === "dimension" && typeof extension.em === "number") return extension.em
    if (type === "dimension" && categoryOf(name)?.name === "letterSpacing")
      return refuse(`letter spacing in px needs $extensions[${quote(vendor)}].em`)
    if (type === "dimension") return pxOf(raw)
    if (type === "number") return numberOf(raw)
    if (type === "fontFamily") {
      const first: unknown = Array.isArray(raw) ? raw[0] : raw
      return typeof first === "string" ? first : refuse("a font family is a name or a list of names")
    }
    if (type === "fontWeight")
      return typeof raw === "string" ? (fontWeights[raw] ?? refuse(`weight ${raw} is not read`)) : numberOf(raw)
    if (type === "strokeStyle")
      return (
        Object.keys(strokeStyles).find((word) => strokeStyles[word] === raw) ??
        refuse("only solid, dashed and dotted lines are read")
      )
    if (type === "shadow") return extension.effects ?? refuse(`a shadow needs $extensions[${quote(vendor)}].effects`)
    if (type === "typography") {
      const fields = fieldsOf(raw, "a typography value")
      return Object.fromEntries(
        Object.entries(fields).flatMap(([field, value]) => {
          if (!(field in typographyTypes)) return []
          if (field === "letterSpacing" && aliasOf(value) === undefined) {
            const fontSize =
              aliasOf(fields.fontSize) === undefined
                ? pxOf(fields.fontSize)
                : refuse("letter spacing in px needs a font size in px")
            return [[field, rounded(pxOf(value) / fontSize, 4)]]
          }
          return [[field, read(typographyTypes[field], value, name, {})]]
        }),
      )
    }
    return refuse(`AirDesign has no ${type} variables`)
  }

  const refusing = (at: readonly string[], step: () => void) => {
    try {
      step()
    } catch (thrown) {
      if (!(thrown instanceof Refusal)) throw thrown
      problems.push(`${at.join(".") || "the file"}: ${thrown.message}`)
    }
  }
  const walk = (node: Fields, path: readonly string[], inherited: string | undefined) => {
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith("$") && key !== "$root") continue
      const at = [...path, key]
      refusing(at, () => {
        const fields = fieldsOf(child, "a token or group")
        const type = typeof fields.$type === "string" ? fields.$type : inherited
        if (!("$value" in fields)) return walk(fields, at, type)
        const name = at.filter((each) => each !== "$root").join(".")
        layer[name] = read(type, fields.$value, name, extensionOf(fields))
      })
    }
  }

  refusing([], () => {
    const root = fieldsOf(tree, "a token file")
    walk(root, [], typeof root.$type === "string" ? root.$type : undefined)
    Object.assign(layer, extensionOf(root))
  })
  return { layer, problems }
}
