import art from "./art.json" with { type: "json" }
import { type Loft, type Trim, bySide, loftOf } from "./body.js"
import { type Clothes } from "./garments.js"
import { type Paint, type Piece, type Stroke, curve } from "./ink.js"
import { type Joint, type Skeleton } from "./skeleton.js"
import { type Flat, type Vec3, type View, flat } from "./view.js"

type ClothSpot = {
  readonly name: string
  readonly shape: string
  readonly on: string
  readonly from: Joint
  readonly to: Joint
  readonly along: number
  readonly span: number
  readonly across: number
  readonly shift: number
}

export type Outfit = {
  readonly widen: Readonly<Record<string, number>>
  readonly paint: Readonly<Record<string, Paint>>
  readonly lofts: readonly Loft[]
  readonly trims: readonly Trim[]
  readonly cloth: readonly ClothSpot[]
  readonly clothes: Clothes
}

type Raw = Readonly<Record<string, unknown>>

export type OutfitName = keyof typeof art.outfits
export const outfitNames = Object.keys(art.outfits) as readonly OutfitName[]

const num = (value: unknown, fallback = 0) => (typeof value === "number" ? value : fallback)

const spotOf = (raw: Raw): ClothSpot => ({
  name: raw.name as string,
  shape: raw.shape as string,
  on: raw.on as string,
  from: raw.from as Joint,
  to: raw.to as Joint,
  along: num(raw.along),
  span: num(raw.span, 1),
  across: num(raw.across),
  shift: num(raw.shift),
})

export function outfitOf(name: OutfitName): Outfit {
  const raw = art.outfits[name]
  return {
    widen: raw.widen as Readonly<Record<string, number>>,
    paint: raw.paint as Readonly<Record<string, Paint>>,
    lofts: bySide(raw.lofts as readonly Raw[]).map(loftOf),
    trims: bySide(raw.trims as readonly Raw[]) as unknown as readonly Trim[],
    cloth: bySide((raw.cloth ?? []) as readonly Raw[]).map(spotOf),
    clothes: raw.clothes as Clothes,
  }
}

const between = (from: Vec3, to: Vec3, t: number): Vec3 => [
  from[0] + (to[0] - from[0]) * t,
  from[1] + (to[1] - from[1]) * t,
  from[2] + (to[2] - from[2]) * t,
]

const marks: Readonly<Record<string, readonly (readonly (readonly number[])[])[]>> = art.marks

function laid(spot: ClothSpot, skeleton: Skeleton, view: View): readonly Stroke[] {
  if (spot.shape.startsWith("fold-")) return []
  const lines = marks[spot.shape] ?? []
  const [from, to] = [skeleton.joints[spot.from].at, skeleton.joints[spot.to].at]
  const [a, b] = [flat(between(from, to, spot.along), view), flat(between(from, to, spot.along + spot.span), view)]
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const len = Math.hypot(dx, dy) || 1
  const [nx, ny] = [-dy / len, dx / len]
  const girth = skeleton.build.girth
  const [width, slide] = [spot.across * girth, spot.shift * girth]
  return lines.map((points) => ({
    name: spot.name,
    d: curve(
      points.map(([s = 0, t = 0]): Flat => [
        a[0] + dx * t + nx * (s * width + slide),
        a[1] + dy * t + ny * (s * width + slide),
      ]),
    ),
    stroke: "ink",
  }))
}

export function dress(pieces: readonly Piece[], outfit: Outfit, skeleton: Skeleton, view: View): Piece[] {
  const next = pieces.map((piece) => ({ ...piece, strokes: [...piece.strokes] }))
  for (const spot of outfit.cloth) {
    const index = next.findIndex((piece) => piece.strokes.some((stroke) => stroke.name === spot.on))
    const piece = next[index]
    const drawn = laid(spot, skeleton, view)
    if (piece === undefined || drawn.length === 0) continue
    next[index] = { ...piece, strokes: [...piece.strokes, ...drawn] }
  }
  return next
}
