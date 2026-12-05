import { sameValue, type TreeNode } from "@airdesign/doom"
import { drawingOfPart, isPart, keepNumberUnits, type PartDrawing, type PartNode } from "./parts/kit.js"

export { isPart, partNamesOf, type PartNode } from "./parts/kit.js"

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
  readonly key?: string
  readonly props?: TemplateProps
  readonly children?: readonly TemplateNode[]
  readonly [plotPartNode]?: true
}

const plotPartNode = Symbol("plot part")

const layoutFields = ["box", "sizing", "layout", "cell", "plot", "graph", "absolute", "clip"] as const
const placing: ReadonlySet<string> = new Set(layoutFields)

export type LayoutProps = Pick<TemplateProps, (typeof layoutFields)[number]>

const blockDrawing = Symbol("block drawing")
type BlockDrawing = TemplateNode & { readonly [blockDrawing]: true }

export type Child = LayoutFrame | PartNode | BlockDrawing

export function drawBlock(node: TemplateNode): BlockDrawing {
  return { ...keepNumberUnits(node), [blockDrawing]: true }
}

export type LayoutFrame = {
  readonly type: "frame"
  readonly name: string
  readonly props?: LayoutProps
  readonly children: readonly Child[]
}

export type Place = LayoutProps & { readonly children?: readonly Child[] }

function paintOf(props: Readonly<Record<string, unknown>>) {
  return Object.fromEntries(Object.entries(props).filter(([key]) => !placing.has(key)))
}

function checkDrawing(node: TemplateNode, drawing: PartDrawing): void {
  if (node.type !== drawing.type) throw new Error(`${node.name}: draw ${node.type} with a part`)
  const paint = paintOf(node.props ?? {})
  const drawn = paintOf(drawing.props)
  for (const key of new Set([...Object.keys(paint), ...Object.keys(drawn)])) {
    if (key === "geometry" && blockDrawing in node) continue
    if (!sameValue(paint[key], drawn[key])) throw new Error(`${node.name}: draw ${key} with a part`)
  }
  const children = node.children ?? []
  if (children.length !== drawing.children.length) throw new Error(`${node.name}: draw children with a part`)
  children.forEach((child, at) => checkDrawing(child, drawing.children[at]!))
}

export function checkLayout(node: Child): void {
  if (isPart(node)) return checkDrawing(node, drawingOfPart(node))
  if (blockDrawing in node) return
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
