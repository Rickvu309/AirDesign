import type { Hex, Motion, Move, Resolved, Timing } from "@airdesign/doom"
import type { Directed } from "../flat/plan/plan.js"

const layer = (id: string, x: number, y: number, w: number, h: number): Resolved => ({
  id,
  type: "frame",
  box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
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
  children: [],
})
export const [button, card, pointer] = ["n:1", "n:2", "n:3"] as const
export const on = (id: string) => id as never
export const mark = (id: string, move?: number) => ({ layer: on(id), ...(move === undefined ? {} : { move }) })

export const says = (moves: Record<string, readonly Omit<Move, "id">[]>, timing: Timing): Directed => ({
  id: "s:1",
  size: { w: 1920, h: 1080 },
  ground: null,
  layers: [layer(button, 100, 800, 200, 60), layer(card, 600, 200, 800, 500), layer(pointer, 1000, 900, 24, 24)],
  timing,
  motion: Object.fromEntries(
    Object.entries(moves).map(([id, own]): [string, Motion] => [
      id,
      { moves: own.map((move, at) => ({ id: at + 1, ...move })) },
    ]),
  ),
  names: { [button]: "Save button", [card]: "Card B" },
  color: (color) => color as Hex,
})
