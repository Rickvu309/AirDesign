import type * as doom from "@airdesign/doom"
import { isGroup, layerKind, nodeKinds, propOf } from "@airdesign/doom"
import type { PanelKind } from "./panel-order"

const visible = (paint: doom.Paint) => paint.visible !== false

export function kindOf(view: doom.Doom, id: doom.NodeId): PanelKind {
  const node = view.nodes.get(id)
  if (node === undefined) return "shape"
  if (node.type === "frame") return isGroup(node) ? "group" : "frame"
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

export type LayerWord = Exclude<doom.NodeKind, "slide" | "line"> | "group" | "connector"

const words: ReadonlySet<string> = new Set(nodeKinds)

export function wordOf(view: doom.Doom, id: doom.NodeId): LayerWord {
  const node = view.nodes.get(id)
  if (node === undefined) return "shape"
  const word = layerKind(node)
  if (word === "frame") return isGroup(node) ? "group" : "frame"
  if (word === "line") return "connector"
  return word !== "slide" && words.has(word) ? (word as LayerWord) : "shape"
}
