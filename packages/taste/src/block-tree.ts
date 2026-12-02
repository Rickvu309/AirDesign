import { sameValue, type TreeNode } from "@airdesign/doom"

type Alias = `{${string}}`
type WithAliases<T> = T extends readonly (infer Item)[]
  ? readonly WithAliases<Item>[]
  : T extends object
    ? { readonly [K in keyof T]: WithAliases<T[K]> }
    : T | Alias

export type TemplateProps = WithAliases<Exclude<NonNullable<TreeNode["props"]>, (...args: never[]) => unknown>>

export type TemplateNode = {
  readonly type: TreeNode["type"]
  readonly name: string
  readonly props?: TemplateProps
  readonly children?: readonly TemplateNode[]
  readonly [plotPartNode]?: true
}

const partNode = Symbol("part")
const plotPartNode = Symbol("plot part")

type PartDrawing = {
  readonly type: TemplateNode["type"]
  readonly props: Readonly<Record<string, unknown>>
  readonly children: readonly PartDrawing[]
}

export type PartNode = TemplateNode & {
  readonly [partNode]: { readonly names: readonly string[]; readonly drawing: PartDrawing }
}

const layoutFields = ["box", "sizing", "layout", "cell", "plot", "graph", "absolute", "clip"] as const
const placing: ReadonlySet<string> = new Set(layoutFields)

export type LayoutProps = Pick<TemplateProps, (typeof layoutFields)[number]>

export type Child = LayoutFrame | PartNode

export type LayoutFrame = {
  readonly type: "frame"
  readonly name: string
  readonly props?: LayoutProps
  readonly children: readonly Child[]
}

export type Place = LayoutProps & { readonly children?: readonly Child[] }

function paintOf(node: TemplateNode) {
  return Object.fromEntries(Object.entries(node.props ?? {}).filter(([key]) => !placing.has(key)))
}

function drawingOf(node: TemplateNode): PartDrawing {
  return { type: node.type, props: paintOf(node), children: (node.children ?? []).map(drawingOf) }
}

export function markPart(node: TemplateNode, ...names: readonly string[]): PartNode {
  return { ...node, [partNode]: { names: [...partNamesOf(node), ...names], drawing: structuredClone(drawingOf(node)) } }
}

export const isPart = (node: TemplateNode): node is PartNode => partNode in node

export const partNamesOf = (node: TemplateNode): readonly string[] => (isPart(node) ? node[partNode].names : [])

function checkDrawing(node: TemplateNode, drawing: PartDrawing): void {
  if (node.type !== drawing.type) throw new Error(`${node.name}: draw ${node.type} with a part`)
  const paint = paintOf(node)
  for (const key of new Set([...Object.keys(paint), ...Object.keys(drawing.props)]))
    if (!sameValue(paint[key], drawing.props[key])) throw new Error(`${node.name}: draw ${key} with a part`)
  const children = node.children ?? []
  if (children.length !== drawing.children.length) throw new Error(`${node.name}: draw children with a part`)
  children.forEach((child, at) => checkDrawing(child, drawing.children[at]!))
}

export function checkLayout(node: LayoutFrame | PartNode): void {
  if (isPart(node)) return checkDrawing(node, node[partNode].drawing)
  const type: string = node.type
  const drawn = type === "frame" ? Object.keys(node.props ?? {}).find((key) => !placing.has(key)) : type
  if (drawn !== undefined) throw new Error(`${node.name}: draw ${drawn} with a part`)
  node.children.forEach(checkLayout)
}

export function plotPart(name: string, children: readonly Child[]): LayoutFrame {
  const frame: LayoutFrame & Pick<TemplateNode, typeof plotPartNode> = {
    type: "frame",
    name,
    children,
    [plotPartNode]: true,
  }
  return frame
}

export function childrenOf(node: TemplateNode): readonly TemplateNode[] {
  const children = node.children ?? []
  if (!children.some((child) => child[plotPartNode])) return children
  const { layout } = node.props ?? {}
  if (typeof layout !== "object" || layout.mode !== "plot") throw new Error(`${node.name}: place plot parts in a plot`)
  return children.flatMap((child) => (child[plotPartNode] ? (child.children ?? []) : [child]))
}
