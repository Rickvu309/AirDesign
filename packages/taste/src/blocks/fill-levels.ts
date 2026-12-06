import type { TreeNode } from "@airdesign/doom"

import { BlockPropertyError } from "../block-props.js"

type Room = { readonly w?: number; readonly h?: number }
type Sized = { readonly sizing?: { readonly minW?: number; readonly minH?: number } }

export function fitsRoom(tree: TreeNode, room: Room) {
  const { sizing } = tree.props as Sized
  return (room.w ?? Infinity) >= (sizing?.minW ?? 0) && (room.h ?? Infinity) >= (sizing?.minH ?? 0)
}

export function firstFilled<L extends { readonly fault: unknown }>(
  levels: number,
  room: Room,
  draw: (level: number) => TreeNode,
  measure: (tree: TreeNode) => L,
): { readonly tree: TreeNode; readonly laid: L; readonly level: number } | undefined {
  for (let level = 0; level < levels; level += 1) {
    let tree: TreeNode
    try {
      tree = draw(level)
    } catch (error) {
      if (error instanceof BlockPropertyError) continue
      throw error
    }
    if (!fitsRoom(tree, room)) continue
    const laid = measure(tree)
    if (laid.fault === undefined) return { tree, laid, level }
  }
  return undefined
}
