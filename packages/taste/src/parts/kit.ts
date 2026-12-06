import { measureWith, numberVariable, textFromMarkdown, type Theme, type Variables } from "@airdesign/doom"
import type { Child, LayoutFrame, TemplateNode } from "../block-tree.js"
import { joinNumberUnits } from "../number-units.js"
import { deckStyle, newDeckTheme } from "../styles.js"
import { formats, variablesOf } from "../variables.js"
import type { Group, Kit } from "./define-part.js"
import type { directNameWidth, legendNames, seriesKeyEntryWidth } from "./legend.js"

const partNode = Symbol("part")

export type PartDrawing = {
  readonly type: TemplateNode["type"]
  readonly props: Readonly<Record<string, unknown>>
  readonly children: readonly PartDrawing[]
}

export type PartNode = TemplateNode & {
  readonly [partNode]: { readonly names: readonly [string, ...string[]]; readonly drawing: PartDrawing }
}

export const isPart = (node: TemplateNode): node is PartNode => partNode in node

export const partNamesOf = (node: TemplateNode): readonly string[] => (isPart(node) ? node[partNode].names : [])

export const drawingOfPart = (node: PartNode): PartDrawing => node[partNode].drawing

export const layoutFields = ["box", "sizing", "layout", "cell", "plot", "graph", "absolute", "clip"] as const
export const placing: ReadonlySet<string> = new Set(layoutFields)

function cloneValue(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value
  if (Array.isArray(value)) return value.map(cloneValue)
  const copy: Record<string, unknown> = {}
  const record = value as Record<string, unknown>
  for (const key in record) if (Object.hasOwn(record, key)) copy[key] = cloneValue(record[key])
  return copy
}

function paintPropsOf(props: Readonly<Record<string, unknown>> | undefined): Record<string, unknown> {
  const copy: Record<string, unknown> = {}
  if (props === undefined) return copy
  for (const key in props) if (Object.hasOwn(props, key) && !placing.has(key)) copy[key] = cloneValue(props[key])
  return copy
}

const drawingOf = (node: TemplateNode): PartDrawing => ({
  type: node.type,
  props: paintPropsOf(node.props as Readonly<Record<string, unknown>> | undefined),
  children: (node.children ?? []).map((child) => (isPart(child) ? child[partNode].drawing : drawingOf(child))),
})

export function keepNumberUnits(node: TemplateNode): TemplateNode {
  const { props } = node
  const text = props?.text
  let updated = node
  if (typeof text === "object" && text.wrap !== "none") {
    const chars = joinNumberUnits(text.chars)
    if (chars !== text.chars) updated = { ...node, props: { ...props, text: { ...text, chars } } }
  }
  const source = updated.children
  if (source === undefined || source.length === 0) return updated
  let next: TemplateNode[] | undefined
  for (let i = 0; i < source.length; i += 1) {
    const child = source[i]!
    const kept = isPart(child) ? child : keepNumberUnits(child)
    if (kept !== child) {
      next ??= source.slice()
      next[i] = kept
    }
  }
  return next === undefined ? updated : { ...updated, children: next }
}

export type Part = {
  readonly name: string
  readonly props: Readonly<Record<string, { readonly options?: readonly unknown[] }>>
  readonly group: Group
  readonly tier: "simple" | "compound"
  readonly holds?: true
  readonly build: (props: unknown, kit: Kit, content?: readonly Child[], owner?: string) => TemplateNode
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const estimateLabel = measureWith({})

export function partKits({
  parts,
  namesForLegend,
  nameWidth,
  keyEntryWidth,
  checkLayout,
}: {
  parts: readonly Part[]
  namesForLegend: typeof legendNames
  nameWidth: typeof directNameWidth
  keyEntryWidth: typeof seriesKeyEntryWidth
  checkLayout: (node: LayoutFrame | PartNode) => void
}) {
  const registered = new Map(parts.map((part) => [part.name, part]))

  return function kitFor(
    owner: { readonly name: string; readonly tier?: Part["tier"] },
    {
      theme = newDeckTheme,
      variables = variablesOf(theme, formats[0]!.size),
      used = () => {},
      squeeze = {},
    }: {
      readonly theme?: Theme
      readonly variables?: Variables
      readonly used?: (part: string, owner: string, props: unknown) => void
      readonly squeeze?: Readonly<Record<string, number>>
    } = {},
  ): Kit {
    return {
      get icons() {
        return deckStyle(theme).icons
      },
      legendNames(entries, groups, sampleSize, fallback) {
        return namesForLegend(this, entries, groups, sampleSize, fallback)
      },
      directNameWidth(text) {
        return nameWidth(this, text)
      },
      seriesKeyEntryWidth(text) {
        return keyEntryWidth(this, text)
      },
      labelSize: (text, style = "caption", width) => estimateLabel(textFromMarkdown(text, style), theme, width ?? null),
      number: (reference) => numberVariable(variables, reference.slice(1, -1)),
      tight: (reference) => squeeze[reference.slice(1, -1)] ?? numberVariable(variables, reference.slice(1, -1)),
      space: (reference) => squeeze[reference.slice(1, -1)] ?? reference,
      part(name, props = {}, { children, layout, ...at } = {}) {
        if (owner.tier === "simple") throw new Error(`${owner.name}: a simple part draws only layers`)
        const part = registered.get(name)
        if (part === undefined) throw new Error(`${owner.name}: unknown part ${name}`)
        if (name === "swatch" && owner.name !== "legend") throw new Error(`${owner.name}: place swatch through legend`)
        if (owner.tier === "compound" && part.tier !== "simple")
          throw new Error(`${owner.name}: use a simple part in place of ${name}`)
        const holds = children !== undefined || layout !== undefined
        if (holds && part.group !== "container" && part.holds !== true)
          throw new Error(`${owner.name}: ${name} holds no content`)
        const placed = { ...at, ...(layout === undefined ? {} : { layout }) }
        checkLayout({ type: "frame", name, props: placed, children: children ?? [] })
        used(name, owner.name, props)
        const node = part.build(props, kitFor(part, { theme, variables, used }), children, owner.name)
        if (holds && part.holds === true && node.type !== "frame")
          throw new Error(`${owner.name}: ${name} holds no content in this treatment`)
        if (layout !== undefined && node.props?.layout !== undefined)
          throw new Error(`${owner.name}: ${name} lays out its own content`)
        const own = node.props?.plot
        const plot = isRecord(own) && isRecord(placed.plot) ? { plot: { ...own, ...placed.plot } } : {}
        const built = keepNumberUnits({ ...node, props: { ...node.props, ...placed, ...plot } })
        return {
          ...built,
          [partNode]: { names: [name, ...partNamesOf(node)], drawing: drawingOf(built) },
        }
      },
    }
  }
}
