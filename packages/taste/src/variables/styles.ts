import { isRefusal, parseTheme, sameValue, type Theme, type VariableLayer } from "@airdesign/doom"

import { filesDir, fs, nodePath } from "./package-files.js"

import clinical from "../../files/procedures/choose-style/styles/clinical.json" with { type: "json" }
import consulting from "../../files/procedures/choose-style/styles/consulting.json" with { type: "json" }
import editorial from "../../files/procedures/choose-style/styles/editorial.json" with { type: "json" }
import house from "../../files/procedures/choose-style/styles/house.json" with { type: "json" }
import midnight from "../../files/procedures/choose-style/styles/midnight.json" with { type: "json" }
import neutral from "../../files/procedures/choose-style/styles/neutral.json" with { type: "json" }
import technical from "../../files/procedures/choose-style/styles/technical.json" with { type: "json" }

type ThemePatch = {
  readonly colors?: Readonly<Record<string, string>>
  readonly textStyles?: Readonly<Record<string, object>>
  readonly variables?: VariableLayer
}

export const iconPolicies = ["none", "functional", "free"] as const
export type IconPolicy = (typeof iconPolicies)[number]

export type StyleVariant = { readonly name: string; readonly theme: Theme; readonly variables: VariableLayer }
export type Style = {
  readonly id: string
  readonly name: string
  readonly icons: IconPolicy
  readonly theme: Theme
  readonly variables: VariableLayer
  readonly variants: readonly StyleVariant[]
}

type StyleFile = {
  readonly id: string
  readonly name: string
  readonly icons: string
  readonly powerPoint: { readonly map: string }
  readonly variables: VariableLayer
  readonly colors: unknown
  readonly fonts: unknown
  readonly textStyles: unknown
  readonly effectStyles: unknown
  readonly variants: Readonly<Record<string, ThemePatch>>
}

function parsed(raw: unknown, where: string): Theme {
  const theme = parseTheme(raw)
  if (isRefusal(theme)) throw new Error(`Invalid style ${where}: ${JSON.stringify(theme)}`)
  return theme
}

function patched(
  theme: Theme,
  { colors, textStyles = {}, variables: _variables, ...rest }: ThemePatch,
  where: string,
): Theme {
  if (Object.keys(rest).length > 0)
    throw new Error(`Invalid style ${where}: a variant holds only colors, textStyles and variables`)
  const base: Readonly<Record<string, object>> = theme.textStyles
  const changed = Object.entries(textStyles).map(([name, value]) => [name, { ...base[name], ...value }])
  return parsed(
    {
      ...theme,
      colors: { ...theme.colors, ...colors },
      textStyles: { ...theme.textStyles, ...Object.fromEntries(changed) },
    },
    where,
  )
}

const isPolicy = (value: string): value is IconPolicy => iconPolicies.some((each) => each === value)

function readStyle({ id, name, icons, powerPoint: _powerPoint, variables, variants, ...values }: StyleFile): Style {
  if (!isPolicy(icons)) throw new Error(`Invalid style ${id}.json: icons must be ${iconPolicies.join(", ")}`)
  const theme = parsed(values, `${id}.json`)
  return {
    id,
    name,
    icons,
    theme,
    variables,
    variants: Object.entries(variants).map(([variant, patch]) => ({
      name: variant,
      theme: patched(theme, patch, `${id}.json variant ${variant}`),
      variables: patch.variables ?? {},
    })),
  }
}

const neutralStyle = readStyle(neutral)
const houseStyle = readStyle(house)
export const newDeckTheme = houseStyle.theme
export const styles: readonly Style[] = [
  ...[clinical, consulting, editorial].map(readStyle),
  houseStyle,
  readStyle(midnight),
  neutralStyle,
  readStyle(technical),
]

export function style(id: unknown): Style | undefined {
  return styles.find((each) => each.id === id)
}

export const offeredStyles: readonly Style[] = [houseStyle]

export function styleOf(theme: Theme): { readonly style: Style; readonly variant?: string } | undefined {
  for (const each of styles) {
    if (sameValue(each.theme, theme)) return { style: each }
    const variant = each.variants.find((candidate) => sameValue(candidate.theme, theme))
    if (variant !== undefined) return { style: each, variant: variant.name }
  }
  return undefined
}

export function baseStyleOf(theme: Theme): { readonly style: Style; readonly variant?: string } | undefined {
  const alike = (each: Theme) =>
    sameValue(each.textStyles, theme.textStyles) && sameValue(each.effectStyles, theme.effectStyles)
  for (const each of styles) {
    if (alike(each.theme)) return { style: each }
    const variant = each.variants.find((candidate) => alike(candidate.theme))
    if (variant !== undefined) return { style: each, variant: variant.name }
  }
  return undefined
}

const raisedFrom = new WeakMap<Theme, Theme>()

export function raisedTheme(theme: Theme, least: number): Theme {
  const textStyles = Object.fromEntries(
    Object.entries(theme.textStyles).map(([name, each]) => {
      const size = Math.max(each.size, least)
      return [name, { ...each, size, tracking: (each.tracking * size) / each.size }]
    }),
  ) as Theme["textStyles"]
  const raised = { ...theme, textStyles }
  raisedFrom.set(raised, theme)
  return raised
}

export function deckStyle(theme: Theme): Style {
  const own = raisedFrom.get(theme) ?? theme
  return (styleOf(own) ?? baseStyleOf(own))?.style ?? neutralStyle
}

export type StyleText = {
  readonly summary: string
  readonly markdown: string
  readonly parameters: readonly { readonly name: string; readonly description: string }[]
}

const parameterPattern = /^- `([^`]+)`:\s*(\S.*|.)$/

function summaryOf(markdown: string): string {
  for (const line of markdown.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed.startsWith("## ")) break
    if (trimmed === "" || trimmed.startsWith("#")) continue
    return trimmed
  }
  return ""
}

function parametersOf(markdown: string): StyleText["parameters"] {
  const parameters: { readonly name: string; readonly description: string }[] = []
  let inParameters = false
  for (const line of markdown.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (/^##\s+/.test(trimmed)) {
      inParameters = /^##\s+parameters\s*$/i.test(trimmed)
      continue
    }
    if (!inParameters) continue
    const matched = parameterPattern.exec(line)
    if (matched !== null) parameters.push({ name: matched[1]!, description: matched[2]!.trim() })
  }
  return parameters
}

export function styleText(id: string): StyleText | undefined {
  if (style(id) === undefined) return undefined
  const markdown = fs()
    .readFileSync(nodePath().join(filesDir(), "procedures", "choose-style", "styles", `${id}.md`), "utf8")
    .trimEnd()
  return { summary: summaryOf(markdown), markdown, parameters: parametersOf(markdown) }
}
