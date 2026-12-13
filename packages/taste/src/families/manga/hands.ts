import art from "./art.json" with { type: "json" }
import { type Stroke, curve, loop } from "./ink.js"
import type { Side } from "./skeleton.js"
import type { Flat } from "./view.js"

type Part =
  | { readonly name: string; readonly shape: readonly (readonly number[])[] }
  | { readonly name: string; readonly line: readonly (readonly number[])[] }
  | { readonly name: string; readonly finger: readonly [readonly number[], readonly number[], number] }

const flats = (points: readonly (readonly number[])[]) => points.map(([a = 0, b = 0]): Flat => [a, b])
const { side: sway, back, tip: reach } = art.fingers

function finger([base0, tip0, girth]: readonly [readonly number[], readonly number[], number]): readonly Flat[] {
  const [base, tip] = flats([base0, tip0]) as [Flat, Flat]
  const [dx, dy] = [tip[0] - base[0], tip[1] - base[1]]
  const length = Math.hypot(dx, dy) || 1
  const [ux, uy] = [dx / length, dy / length]
  const [nx, ny] = [-uy * girth, ux * girth]
  return [
    [base[0] + nx, base[1] + ny],
    [tip[0] + nx * sway - ux * girth * back, tip[1] + ny * sway - uy * girth * back],
    [tip[0] + ux * girth * reach, tip[1] + uy * girth * reach],
    [tip[0] - nx * sway - ux * girth * back, tip[1] - ny * sway - uy * girth * back],
    [base[0] - nx, base[1] - ny],
  ]
}

function strokeOf(part: Part): Stroke {
  if ("shape" in part) return { name: part.name, d: loop(flats(part.shape)), fill: "paper", stroke: "ink" }
  if ("finger" in part) return { name: part.name, d: loop(finger(part.finger)), fill: "paper", stroke: "ink" }
  return { name: part.name, d: curve(flats(part.line)), stroke: "ink" }
}

export type HandShape = keyof typeof art.hands
export const handShapes = Object.keys(art.hands) as readonly HandShape[]

export function drawHand(hand: HandShape, side: Side): { readonly strokes: readonly Stroke[]; readonly flip: boolean } {
  const parts = art.hands[hand] as readonly Part[]
  return { strokes: parts.map(strokeOf), flip: side === "right" }
}
