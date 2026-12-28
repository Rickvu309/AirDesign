import type { Resolved } from "@airdesign/doom"
import type { FlatShot } from "./shot.js"

export const framed = (id: string, size: FlatShot["size"], children: readonly Resolved[]): Resolved => ({
  id,
  type: "frame",
  box: { x: 0, y: 0, ...size, rotation: 0, flipH: false, flipV: false },
  opacity: 1,
  fills: [],
  strokes: [],
  stroke: null,
  radius: [0, 0, 0, 0],
  effects: [],
  geometry: null,
  text: null,
  clip: false,
  mask: false,
  children,
})
