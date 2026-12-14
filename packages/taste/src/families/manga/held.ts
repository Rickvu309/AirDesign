import { mangaFacts as f } from "./facts.js"
import held from "./held.json" with { type: "json" }
import hands from "./hands.json" with { type: "json" }
import { type Paint, type Stroke, mapped } from "./ink.js"
import type { Placed, Side } from "./skeleton.js"
import { type Flat, type Vec3, type View, apply, flat, nearness, plus, scaled } from "./view.js"

export type HeldName = keyof typeof held.props
export const heldNames = Object.keys(held.props) as readonly HeldName[]

type Hold = { readonly wrist: Placed; readonly hand: number; readonly view: View }

const titleOf = (kind: string) => {
  const words = kind.replaceAll("-", " ")
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function gripAt(side: Side, { wrist, hand, view }: Hold): Vec3 {
  const [x = 0, y = 0, z = 0] = hands.grip.at
  const mirror = side === "right" ? -1 : 1
  return plus(wrist.at, apply(wrist.turn, scaled([x * mirror, y, z], hand * nearness(wrist.at, view))))
}

export function gripOf(side: Side, hold: Hold): { at: Flat; toward: Flat; near: number } {
  const { wrist, view } = hold
  const near = nearness(wrist.at, view)
  const at = gripAt(side, hold)
  const [gx, gy] = flat(at, view)
  const [tx, ty] = flat(plus(at, apply(wrist.turn, [0, 0, 1])), view)
  return { at: [gx, gy], toward: [tx - gx, ty - gy], near }
}

export function heldStrokes(kind: HeldName, side: Side, hold: Hold): readonly Stroke[] {
  const { heads, span, follow, strokes } = held.props[kind]
  const { at, toward, near } = gripOf(side, hold)
  const scale = (heads / span) * near
  const reach = Math.hypot(...toward)
  const squash = follow ? Math.max(f.thinnest, Math.min(1, reach)) : 1
  const [ux, uy] = follow && reach > 0 ? [toward[0] / reach, toward[1] / reach] : [0, -1]
  const [cos, sin] = [-uy, ux]
  const place = (x: number, y: number): Flat => {
    const [px, py] = [x * scale, y * scale * squash]
    return [at[0] + px * cos - py * sin, at[1] + px * sin + py * cos]
  }
  const name = titleOf(kind)
  return strokes.map(([, path = "", fill = "", ink = "", line = 0]): Stroke => ({
    name,
    d: mapped(String(path), place),
    ...(fill === "" ? {} : { fill: fill as Paint }),
    ...(ink === "" ? {} : { stroke: ink as Paint }),
    ...(line === 0 ? {} : { width: Math.max(f.interior, Number(line) * scale) }),
  }))
}
