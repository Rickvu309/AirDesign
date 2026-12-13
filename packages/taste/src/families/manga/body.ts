import art from "./art.json" with { type: "json" }
import { mangaFacts as f } from "./facts.js"
import { type Paint, type Stroke, curve, evened, hull, loop } from "./ink.js"
import { type Joint, type Skeleton, sides } from "./skeleton.js"
import { type Flat, type Vec3, type View, apply, flat, plus, project, scaled } from "./view.js"

type Section = readonly number[]
export type Loft = {
  readonly name: string
  readonly from: Joint
  readonly to: Joint
  readonly sections: readonly Section[]
  readonly paint: Paint
  readonly bias: number
}
export type Trim = {
  readonly name: string
  readonly on: string
  readonly joint: Joint
  readonly points: readonly (readonly number[])[]
  readonly closed?: boolean
  readonly paint?: Paint
}
type Raw = Readonly<Record<string, unknown>>

const sided = (text: string, side: string) =>
  text.replaceAll("{side}", side).replaceAll("{Side}", side === "left" ? "Left" : "Right")

export function bySide<T extends Raw>(items: readonly T[]): readonly T[] {
  return items.flatMap((item) => {
    if (!Object.values(item).some((value) => typeof value === "string" && value.includes("{side}"))) return [item]
    return sides.map(
      (side) =>
        Object.fromEntries(
          Object.entries(item).map(([key, value]) => [key, typeof value === "string" ? sided(value, side) : value]),
        ) as T,
    )
  })
}

export const loftOf = (raw: Raw): Loft => ({
  name: raw.name as string,
  from: raw.from as Joint,
  to: raw.to as Joint,
  sections: raw.sections as readonly Section[],
  paint: (raw.paint as Paint | undefined) ?? "paper",
  bias: (raw.bias as number | undefined) ?? 0,
})

export const bodyLofts: readonly Loft[] = bySide(art.lofts as readonly Raw[]).map(loftOf)

const ring = Array.from({ length: f.loftRing }, (_, i) => (i / f.loftRing) * Math.PI * 2)
const caps = Array.from({ length: f.sweepCaps }, (_, i) => (i / (f.sweepCaps - 1) - 1 / 2) * 2 * f.capSpan)
const unit = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

export type Shaped = { readonly depth: number; readonly stroke: Stroke }

export function shapedLoft(loft: Loft, skeleton: Skeleton, view: View, girth: number): Shaped {
  const [from, to] = [skeleton.joints[loft.from], skeleton.joints[loft.to]]
  const along: Vec3 = [to.at[0] - from.at[0], to.at[1] - from.at[1], to.at[2] - from.at[2]]
  const bone = unit(along)
  const lateral = apply(from.turn, [1, 0, 0])
  const dot = lateral[0] * bone[0] + lateral[1] * bone[1] + lateral[2] * bone[2]
  const side = unit(plus(lateral, scaled(bone, -dot)))
  const front = cross(bone, side)
  const points = loft.sections.flatMap(([t = 0, across = 0, deep = 0]) => {
    const [a, d] = [across * girth, deep * girth]
    const centre = plus(from.at, scaled(along, t))
    return ring.flatMap((turn) =>
      caps.map((cap) => {
        const [cos, sin] = [Math.cos(cap), Math.sin(cap)]
        const offset = plus(
          plus(scaled(side, Math.cos(turn) * a * cos), scaled(front, Math.sin(turn) * d * cos)),
          scaled(bone, Math.min(a, d) * sin),
        )
        return flat(plus(centre, offset), view)
      }),
    )
  })
  const outline = evened(hull(points))
  const depthOf = (a: Joint, b: Joint) =>
    project(scaled(plus(skeleton.joints[a].at, skeleton.joints[b].at), f.middle), view)[2]
  const toward = (a: Joint, b: Joint) => {
    const [from, to] = [skeleton.joints[a].at, skeleton.joints[b].at]
    const rise = project(to, view)[2] - project(from, view)[2]
    return rise > Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) * f.middle
  }
  let depth = depthOf(loft.from, loft.to) + loft.bias
  for (const side of sides) {
    if (loft.to === `${side}Elbow` && !toward(`${side}Elbow`, `${side}Wrist`))
      depth = Math.max(depth, depthOf(loft.to, `${side}Wrist`) + f.smallest)
    if (loft.name === "Skirt") depth = Math.max(depth, depthOf(`${side}Knee`, `${side}Ankle`) + f.smallest)
  }
  return {
    depth,
    stroke: { name: loft.name, d: loop(outline), fill: loft.paint, stroke: "ink" },
  }
}

export function trimOf(trim: Trim, skeleton: Skeleton, view: View): readonly Stroke[] {
  const joint = skeleton.joints[trim.joint]
  const points = trim.points.map(([a = 0, b = 0, c = 0]): Vec3 => [a, b, c])
  const centre = points.reduce((sum, p) => plus(sum, scaled(p, 1 / points.length)), [0, 0, 0] as Vec3)
  const [, , facing] = project(apply(joint.turn, [centre[0], 0, centre[2]]), view)
  if (facing < -f.smallest) return []
  const seen = points.map((p): Flat => flat(plus(joint.at, apply(joint.turn, p)), view))
  if (trim.closed === true) return [{ name: trim.name, d: loop(seen), fill: trim.paint ?? "paper", stroke: "ink" }]
  return [{ name: trim.name, d: curve(seen), stroke: "ink" }]
}
