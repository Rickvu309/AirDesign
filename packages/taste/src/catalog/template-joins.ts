import type { End, NodeId, TreeNode } from "@airdesign/doom"

import { BlockPropertyError, childrenOf, type TemplateNode } from "../tree/index.js"
import { type ReadBinding, resolveProps } from "../pieces.js"

type Settable = Exclude<NonNullable<TreeNode["props"]>, (...args: never[]) => unknown>
type Ids = Readonly<Record<string, NodeId>>

const joinedLayers = (props: Settable | undefined): readonly string[] =>
  props?.geometry?.kind === "line"
    ? [props.geometry.start, props.geometry.end].flatMap((end) => ("node" in end ? [end.node] : []))
    : []

function joining(props: Settable): NonNullable<TreeNode["props"]> {
  const geometry = props.geometry
  if (geometry?.kind !== "line") return props
  const end = (at: End, ids: Ids): End => ("node" in at ? { ...at, node: ids[at.node]! } : at)
  return (ids: Ids) => ({
    ...props,
    geometry: { ...geometry, start: end(geometry.start, ids), end: end(geometry.end, ids) },
  })
}

export class RepeatedPartError extends BlockPropertyError {}

export class BlankPartError extends BlockPropertyError {}

export function resolved(node: TemplateNode, bind: ReadBinding): TreeNode {
  const children = childrenOf(node)
  const names = children.map((child) => child.name)
  if (names.includes("")) throw new BlankPartError("props", `${node.name}: an item has no name; give it words`)
  const twice = names.find((name, at) => names.indexOf(name) !== at)
  if (twice !== undefined)
    throw new RepeatedPartError("props", `${node.name}: two of its items draw as one; make each item different`)
  return {
    type: node.type,
    name: node.name,
    ...(node.key === undefined ? {} : { key: node.key }),
    ...(node.was === undefined ? {} : { was: node.was }),
    props: joining(resolveProps(node.props ?? {}, bind) as Settable),
    ...(node.children === undefined ? {} : { children: children.map((child) => resolved(child, bind)) }),
  }
}

export function checkJoins(frame: TemplateNode): void {
  const all: TemplateNode[] = []
  const walk = (each: TemplateNode) => {
    all.push(each)
    childrenOf(each).forEach(walk)
  }
  walk(frame)
  const counts = new Map<string, number>()
  for (const { name } of all) counts.set(name, (counts.get(name) ?? 0) + 1)
  for (const each of all)
    for (const layer of joinedLayers(each.props as Settable))
      if (counts.get(layer) !== 1)
        throw new BlockPropertyError(
          "props",
          `${frame.name}: ${each.name} joins ${layer}, which ${counts.has(layer) ? "names more than one layer" : "names no layer"}`,
        )
}
