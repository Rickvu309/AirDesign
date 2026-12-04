import type * as doom from "@airdesign/doom"
import { propOf } from "@airdesign/doom"
import type { PanelKind } from "./panel-order"

export function isGroup(view: doom.Doom, id: doom.NodeId): boolean {
  const node = view.nodes.get(id)
  if (node === undefined || node.type !== "frame") return false
  const sizing = propOf(node, "sizing")
  return (
    (propOf(node, "fills") ?? []).length === 0 &&
    (propOf(node, "strokes") ?? []).length === 0 &&
    (propOf(node, "layout")?.mode ?? "none") === "none" &&
    sizing?.w === "hug" &&
    sizing.h === "hug"
  )
}

const visible = (paint: doom.Paint) => paint.visible !== false

export function kindOf(view: doom.Doom, id: doom.NodeId): PanelKind {
  const node = view.nodes.get(id)
  if (node === undefined) return "shape"
  if (node.type === "frame") return isGroup(view, id) ? "group" : "frame"
  const geometry = propOf(node, "geometry")
  if (geometry?.kind === "line") return "connector"
  if (geometry?.kind === "icon") return "icon"
  const fills = (propOf(node, "fills") ?? []).filter(visible)
  const text = propOf(node, "text")
  if (text === undefined && fills.some((paint) => paint.kind === "image")) return "picture"
  const drawn = geometry !== undefined && geometry.kind !== "rect"
  const painted = fills.length > 0 || (propOf(node, "strokes") ?? []).some(visible)
  return text !== undefined && !drawn && !painted ? "text" : "shape"
}
