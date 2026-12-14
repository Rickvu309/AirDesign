import { pathSegments } from "@airdesign/doom"
import { mangaFacts as f } from "./facts.js"
import held from "./held.json" with { type: "json" }
import { type HandShape, handGrip } from "./hands.js"
import { type Paint, type Stroke, mapped } from "./ink.js"
import type { Placed, Side } from "./skeleton.js"
import { type Flat, type Vec3, type View, apply, flat, nearness, plus, scaled } from "./view.js"

export type HeldName = keyof typeof held.props
export const heldNames = Object.keys(held.props) as readonly HeldName[]

type Prop = {
  readonly heads: number
  readonly span: number
  readonly follow: boolean
  readonly hand?: HandShape
  readonly bind?: number
  readonly clear?: readonly string[]
  readonly hide?: readonly string[]
  readonly raise?: readonly (readonly number[])[]
  readonly strokes: readonly (readonly (string | number)[])[]
}
const props = held.props as Readonly<Record<HeldName, Prop>>

type Face = { readonly at: Flat; readonly near: number }
type Hold = {
  readonly wrist: Placed
  readonly hand: number
  readonly view: View
  readonly face?: Face
  readonly shape?: HandShape
}

export const handFor = (kind: HeldName): HandShape => props[kind].hand ?? "grip"

const titleOf = (kind: string) => {
  const words = kind.replaceAll("-", " ")
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function gripAt(side: Side, { wrist, hand, view, shape = "grip" }: Hold): Vec3 {
  const [x, y, z] = handGrip(shape).at
  const mirror = side === "right" ? -1 : 1
  return plus(wrist.at, apply(wrist.turn, scaled([x * mirror, y, z], hand * nearness(wrist.at, view))))
}

export function gripOf(side: Side, hold: Hold): { at: Flat; toward: Flat; near: number } {
  const { wrist, view } = hold
  const near = nearness(wrist.at, view)
  const at = gripAt(side, hold)
  const [gx, gy] = flat(at, view)
  const [ax, ay, az] = handGrip(hold.shape ?? "grip").axis
  const mirror = side === "right" ? -1 : 1
  const [tx, ty] = flat(plus(at, apply(wrist.turn, [ax * mirror, ay, az])), view)
  return { at: [gx, gy], toward: [tx - gx, ty - gy], near }
}

export function bladeOf(kind: HeldName, side: Side, hold: Hold) {
  const { heads, span, bind } = props[kind]
  if (bind === undefined) return undefined
  return { at: gripAt(side, hold), toward: apply(hold.wrist.turn, [0, 0, 1]), reach: (bind / span) * heads }
}

export function raiseOf(kind: HeldName): readonly Vec3[] | undefined {
  const raise = props[kind].raise
  if (raise === undefined || raise.length < 2) return undefined
  return raise.map(([a = 0, b = 0, c = 0]): Vec3 => [a, b, c])
}

function crosses([px, py]: Flat, [qx, qy]: Flat, [x0, y0, x1, y1]: readonly number[]) {
  let [low, high] = [0, 1]
  const [dx, dy] = [qx - px, qy - py]
  for (const [p, q] of [
    [-dx, px - x0!],
    [dx, x1! - px],
    [-dy, py - y0!],
    [dy, y1! - py],
  ] as const) {
    if (p === 0 && q < 0) return false
    if (p === 0) continue
    const t = q / p
    if (p < 0) low = Math.max(low, t)
    else high = Math.min(high, t)
    if (low > high) return false
  }
  return true
}

function pointsOf(d: string): readonly Flat[] {
  return pathSegments(d).flatMap((s) => (s.kind === "close" ? [] : [[s.to.x, s.to.y] as Flat]))
}

function boxOf(face: Face): readonly number[] {
  const [w = 0, h = 0] = held.face.map((each) => each * face.near)
  return [face.at[0] - w, face.at[1] - h, face.at[0] + w, face.at[1] + h]
}

const meets = (points: readonly Flat[], place: (x: number, y: number) => Flat, box: readonly number[]) =>
  points.some((p, i) => crosses(place(...p), place(...points[(i + 1) % points.length]!), box))

function upright(prop: Prop, place: (up: Flat) => (x: number, y: number) => Flat, at: Flat, face?: Face): Flat {
  const clear = prop.clear ?? []
  if (clear.length === 0 || face === undefined) return [0, -1]
  const box = boxOf(face)
  const lines = prop.strokes.filter(([name]) => clear.includes(String(name))).map(([, d]) => pointsOf(String(d)))
  const [step = 1, most = 0] = held.lean
  const away = at[0] >= face.at[0] ? 1 : -1
  const tilts = Array.from({ length: Math.floor(most / step) + 1 }, (_, i) => i * step).flatMap((angle) =>
    angle === 0 ? [0] : [angle * away, -angle * away],
  )
  const ups = tilts.map((angle): Flat => {
    const rad = (angle * Math.PI) / f.halfTurn
    return [Math.sin(rad), -Math.cos(rad)]
  })
  return (
    ups.find((up) => {
      const to = place(up)
      return lines.every((points) => !meets(points, to, box))
    }) ?? ups[0]!
  )
}

export function heldStrokes(kind: HeldName, side: Side, hold: Hold): readonly Stroke[] {
  const prop = props[kind]
  const { heads, span, follow, strokes } = prop
  const { at, toward, near } = gripOf(side, hold)
  const scale = (heads / span) * near
  const reach = Math.hypot(...toward)
  const squash = follow ? Math.max(f.thinnest, Math.min(1, reach)) : 1
  const placer =
    ([ux, uy]: Flat) =>
    (x: number, y: number): Flat => {
      const [cos, sin] = [-uy, ux]
      const [px, py] = [x * scale, y * scale * squash]
      return [at[0] + px * cos - py * sin, at[1] + px * sin + py * cos]
    }
  const up: Flat = follow && reach > 0 ? [toward[0] / reach, toward[1] / reach] : upright(prop, placer, at, hold.face)
  const place = placer(up)
  const name = titleOf(kind)
  const face = hold.face
  const hidden = (part: string, path: string) =>
    face !== undefined &&
    (prop.hide ?? []).includes(part) &&
    path.split("M").some((spoke) => spoke !== "" && meets(pointsOf("M" + spoke).slice(0, 2), place, boxOf(face)))
  return strokes
    .filter(([part, path]) => !hidden(String(part), String(path)))
    .map(([, path = "", fill = "", ink = "", line = 0]): Stroke => ({
      name,
      d: mapped(String(path), place),
      ...(fill === "" ? {} : { fill: fill as Paint }),
      ...(ink === "" ? {} : { stroke: ink as Paint }),
      ...(line === 0 ? {} : { width: Math.max(f.interior, Number(line) * scale) }),
    }))
}
