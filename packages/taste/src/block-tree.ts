import type { TreeNode } from "@airdesign/doom"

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
}

const partNode = Symbol("part")

type PartNode = TemplateNode & { readonly [partNode]: true }

export type LayoutFrame = {
  readonly type: "frame"
  readonly name: string
  readonly props?: TemplateProps & { readonly text?: never; readonly geometry?: never }
  readonly children?: readonly (LayoutFrame | PartNode)[]
}

export function markPart(node: TemplateNode): PartNode {
  return { ...node, [partNode]: true }
}

export function checkLayout(node: LayoutFrame | PartNode): void {
  if (partNode in node) return
  if (node.type !== "frame" || node.props?.text !== undefined || node.props?.geometry !== undefined)
    throw new Error(`${node.name}: use a part for drawing layers`)
  node.children?.forEach(checkLayout)
}
