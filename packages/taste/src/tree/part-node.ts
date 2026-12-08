import type { TemplateNode } from "./block-tree.js"
import { joinNumberUnits } from "./number-units.js"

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

export const asPart = (node: TemplateNode, names: readonly [string, ...string[]]): PartNode => ({
  ...node,
  [partNode]: { names, drawing: drawingOf(node) },
})
