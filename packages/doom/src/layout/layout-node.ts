import type { Layout, Sizing } from "../model/index.js"
import type { Props, PropName } from "../model/index.js"
import type { Box } from "../model/index.js"
import type { Node } from "../model/index.js"

export type Mode = Sizing["w"]

export const nothing: Box = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false }
export const factor = { top: 0, left: 0, center: 0.5, bottom: 1, right: 1 } as const

export const prop = <K extends PropName>(node: Node, key: K): Props[K] | undefined => (node as Partial<Props>)[key]
export const storedBox = (node: Node): Box => prop(node, "box") ?? nothing
export const layoutOf = (node: Node): Layout => prop(node, "layout") ?? { mode: "none" }
export const isLine = (node: Node) => prop(node, "geometry")?.kind === "line"

export function isGroup(node: Node | undefined): boolean {
  if (node?.type !== "frame") return false
  const sizing = prop(node, "sizing")
  return (
    sizing?.w === "hug" &&
    sizing.h === "hug" &&
    layoutOf(node).mode === "none" &&
    (prop(node, "fills") ?? []).length === 0 &&
    (prop(node, "strokes") ?? []).length === 0
  )
}

export function freeGroup(node: Node): boolean {
  return isGroup(node) && prop(node, "clip") !== true && prop(node, "mask") !== true
}

export function modes(node: Node): { readonly w: Mode; readonly h: Mode } {
  const sizing = prop(node, "sizing") ?? { w: "fixed", h: "fixed" }
  const resize = node.type === "shape" ? prop(node, "text")?.resize : undefined
  return {
    w: sizing.w !== "fixed" ? sizing.w : resize === "widthAndHeight" ? "hug" : "fixed",
    h: sizing.h !== "fixed" ? sizing.h : resize === "height" || resize === "widthAndHeight" ? "hug" : "fixed",
  }
}

export function pinned(node: Node): number {
  const text = node.type === "shape" ? prop(node, "text") : undefined
  return text?.resize === "height" ? factor[text.alignV] : 0
}
