import * as doom from "@airdesign/doom"
import { orderKeyBetween } from "@airdesign/doom"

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
  ],
}

export function layers(fold: doom.Doom): doom.NodeId[] {
  return [...fold.nodes]
    .filter(([, node]) => node.type === "shape" || node.type === "frame")
    .map(([node]) => node)
    .sort()
}
