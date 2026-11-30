import { doomFromTree, measureWith, type Resolved, resolveSlide, type Theme, type TreeNode } from "@airdesign/doom"
import type { Room } from "./definition.js"

const estimate = measureWith({})

export function laidOut(tree: TreeNode, theme: Theme, h: number, room: Room = {}): Resolved | undefined {
  const props = typeof tree.props === "object" ? tree.props : {}
  const box = props.box === undefined ? undefined : { ...props.box, x: 0, y: 0, w: room.w ?? props.box.w }
  const placed: TreeNode = { ...tree, props: { ...props, ...(box === undefined ? {} : { box }) } }
  const grown = doomFromTree({ theme, size: { w: box?.w ?? 0, h }, slides: [{ children: [placed] }] })
  return resolveSlide(grown.doom, grown.slides[0]!, estimate)[0]
}
