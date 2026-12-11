import { type Layout, sameValue, type TreeNode } from "@airdesign/doom"
import {
  drawingOfPart,
  isPart,
  keepNumberUnits,
  layoutFields,
  placing,
  type PartDrawing,
  type PartNode,
} from "./part-node.js"
import { quote } from "./deck-words.js"

export { isPart, partNamesOf, type PartNode } from "./part-node.js"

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
  readonly was?: readonly (readonly string[])[]
  readonly props?: TemplateProps
  readonly children?: readonly TemplateNode[]
  readonly [plotPartNode]?: true
}

const plotPartNode = Symbol("plot part")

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

function checkDrawing(node: TemplateNode, drawing: PartDrawing): void {
  if (node.type !== drawing.type) throw new Error(`${quote(node.name)}: draw ${node.type} with a part`)
  const nodeProps = (node.props ?? {}) as Readonly<Record<string, unknown>>
  const drawnProps = drawing.props
  const allowGeometry = blockDrawing in node
  for (const key in nodeProps) {
    if (!Object.hasOwn(nodeProps, key) || placing.has(key) || (key === "geometry" && allowGeometry)) continue
    if (!sameValue(nodeProps[key], drawnProps[key])) throw new Error(`${quote(node.name)}: draw ${key} with a part`)
  }
  for (const key in drawnProps) {
    if (!Object.hasOwn(drawnProps, key) || placing.has(key) || (key === "geometry" && allowGeometry)) continue
    if (!Object.hasOwn(nodeProps, key) && drawnProps[key] !== undefined)
      throw new Error(`${quote(node.name)}: draw ${key} with a part`)
  }
  const children = node.children ?? []
  if (children.length !== drawing.children.length) throw new Error(`${quote(node.name)}: draw children with a part`)
  for (let at = 0; at < children.length; at += 1) checkDrawing(children[at]!, drawing.children[at]!)
}

export function checkLayout(node: Child): void {
  if (isPart(node)) return checkDrawing(node, drawingOfPart(node))
  if (blockDrawing in node) return
  const type: string = node.type
  const drawn = type === "frame" ? Object.keys(node.props ?? {}).find((key) => !placing.has(key)) : type
  if (drawn !== undefined) throw new Error(`${quote(node.name)}: draw ${drawn} with a part`)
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
  if (typeof layout !== "object" || layout.mode !== "plot")
    throw new Error(`${quote(node.name)}: place plot parts in a plot`)
  return children.flatMap((child) => (child[plotPartNode] ? (child.children ?? []) : [child]))
}

export const noPadding = { t: 0, r: 0, b: 0, l: 0 } as const

export const originBox = <W, H>(w: W, h: H) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false }) as const

type Arrange<Mode extends Layout["mode"]> = WithAliases<Omit<Extract<Layout, { readonly mode: Mode }>, "mode">>
type Placing = Omit<LayoutProps, "layout">
type FlowFrame = Placing & Partial<Arrange<"row" | "column">>
type GridFrame = Placing & Omit<Arrange<"grid">, "gap" | "padding"> & Partial<Arrange<"grid">>
type PlotFrame = Placing & Omit<Arrange<"plot">, "padding"> & Partial<Arrange<"plot">>
type Inner = Child | TemplateNode
type Framed<C extends Inner> = Omit<LayoutFrame, "children"> & { readonly children: readonly C[] }

const flowFrame =
  (mode: "row" | "column") =>
  <C extends Inner>(
    name: string,
    { gap = 0, padding = noPadding, align = "top-left", wrap, ...place }: FlowFrame,
    children: readonly C[],
  ): Framed<C> => ({
    type: "frame",
    name,
    props: { ...place, layout: { mode, gap, padding, align, ...(wrap === undefined ? {} : { wrap }) } },
    children,
  })

export const columnFrame = flowFrame("column")
export const rowFrame = flowFrame("row")

export const gridFrame = <C extends Inner>(
  name: string,
  { columns, rows, gap = 0, padding = noPadding, ...place }: GridFrame,
  children: readonly C[],
): Framed<C> => ({
  type: "frame",
  name,
  props: { ...place, layout: { mode: "grid", columns, rows, gap, padding } },
  children,
})

export const plotFrame = <C extends Inner>(
  name: string,
  { x, y, padding = noPadding, ...place }: PlotFrame,
  children: readonly C[],
): Framed<C> => ({ type: "frame", name, props: { ...place, layout: { mode: "plot", x, y, padding } }, children })
