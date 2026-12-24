import * as doom from "@airdesign/doom"
import { orderKeyBetween } from "@airdesign/doom"
import { style, variablesOf } from "@airdesign/taste"

export const deckName = "storm"

const id = doom.nodeId

export const [deckNode, row, slide, title, card, frame] = [
  id("w:1"),
  id("w:2"),
  id("w:3"),
  id("w:4"),
  id("w:5"),
  id("w:6"),
]

export const under = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })

export const words = (chars: string): doom.Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
})

export const placed = (x: number) => ({
  x,
  y: 0,
  w: 100 + (x % 5) * 20,
  h: 50,
  rotation: 0,
  flipH: false,
  flipV: false,
})

export const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: deckNode, prop: "theme", value: style("neutral")!.theme },
    { node: deckNode, prop: "size", value: { w: 1920, h: 1080 } },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: under(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: under(row) },
    { node: title, prop: "type", value: "shape" },
    { node: title, prop: "parent", value: under(slide) },
    { node: title, prop: "text", value: words("Title") },
    { node: card, prop: "type", value: "shape" },
    { node: card, prop: "parent", value: under(slide) },
    { node: card, prop: "box", value: placed(0) },
    { node: frame, prop: "type", value: "frame" },
    { node: frame, prop: "parent", value: under(slide) },
    {
      node: frame,
      prop: "radius",
      value: variablesOf(style("neutral")!.theme, { w: 1920, h: 1080, product: "deck" })["radius.card"],
    },
    { node: frame, prop: "bound", value: { radius: "radius.card" } },
  ],
}

export function insideBlock(fold: doom.Doom, node: doom.NodeId): boolean {
  for (
    let at = doom.parentOf(fold.nodes.get(node))?.id, hops = 0;
    at !== undefined && hops <= fold.nodes.size;
    at = doom.parentOf(fold.nodes.get(at))?.id, hops += 1
  )
    if (doom.propOf(fold.nodes.get(at), "origin") != null) return true
  return false
}

export function layers(fold: doom.Doom): doom.NodeId[] {
  return [...fold.nodes]
    .filter(([id, node]) => (node.type === "shape" || node.type === "frame") && !insideBlock(fold, id))
    .map(([node]) => node)
    .sort()
}
