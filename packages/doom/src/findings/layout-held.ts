import { type Doom, type NodeId, propOf, type Rect } from "../model/index.js"
import type { Placed } from "./layout-overlaps.js"
import { union } from "./layout-rects.js"

export const spill = 1

type Spill = { readonly need: number; readonly room: number; readonly side?: "w" }

export function heldSpills(doom: Doom, id: NodeId, box: Rect, laid: readonly Placed[]): readonly Spill[] {
  const worded = laid.filter((kid) => kid.worded).map((kid) => kid.box)
  const layout = propOf(doom.nodes.get(id), "layout")
  if (worded.length === 0 || layout === undefined || layout.mode === "none") return []
  const lane = layout.mode === "graph" ? { [layout.direction === "right" ? "t" : "l"]: 0 } : {}
  const { t, r, b, l } = { ...layout.padding, ...lane }
  const inner = { x: box.x + l, y: box.y + t, w: box.w - l - r, h: box.h - t - b }
  const held = union([inner, ...worded]) ?? inner
  const tall = { need: Math.ceil(held.h + t + b), room: Math.round(box.h) }
  const wide = { need: Math.ceil(held.w + l + r), room: Math.round(box.w), side: "w" as const }
  return [tall, wide].filter(({ need, room }) => need > room + spill)
}
