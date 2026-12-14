import { mangaFacts as f } from "./facts.js"
import data from "./hands.json" with { type: "json" }
import { type Piece, type Stroke, curve, evened, hull, loop } from "./ink.js"
import type { Placed, Side } from "./skeleton.js"
import { type Flat, type Vec3, type View, apply, nearness, plus, project, scaled } from "./view.js"

type Curl = readonly [number, number, number]

type Shape = {
  readonly fingers: readonly Curl[]
  readonly spread: readonly number[]
  readonly thumb: readonly Vec3[]
  readonly merged?: boolean
  readonly grip?: Vec3
  readonly axis?: Vec3
}
type Hands = {
  readonly ring: number
  readonly taper: readonly number[]
  readonly thenar: readonly [number, number]
  readonly crease: { readonly curl: number; readonly reach: number; readonly bow: number }
  readonly split: readonly number[]
  readonly knuckles: readonly (readonly [number, number, number, number])[]
  readonly phalanges: readonly number[]
  readonly thumb: readonly number[]
  readonly palm: readonly Vec3[]
  readonly shapes: Readonly<Record<keyof typeof data.shapes, Shape>>
}
const { knuckles, phalanges, palm, shapes, ...art } = data as unknown as Hands
const fist = data.grip.at as unknown as Vec3

export type HandShape = keyof typeof shapes
export const handShapes = Object.keys(shapes) as readonly HandShape[]

export const handGrip = (hand: HandShape): { readonly at: Vec3; readonly axis: Vec3; readonly apart: boolean } => ({
  at: shapes[hand].grip ?? fist,
  axis: shapes[hand].axis ?? [0, 0, 1],
  apart: shapes[hand].grip !== undefined,
})

const rad = (deg: number) => (deg * Math.PI) / f.halfTurn

export function fingerChains(hand: HandShape): readonly (readonly Vec3[])[] {
  const shape = shapes[hand]
  const fingers = knuckles.map(([y, z, length], i) => {
    const spread = rad(shape.spread[i] ?? 0)
    let bend = 0
    let at: Vec3 = [0, y, z]
    const chain: Vec3[] = [at]
    shape.fingers[i]!.forEach((curl, joint) => {
      bend += rad(curl)
      const step = length * phalanges[joint]!
      const across = Math.cos(bend)
      at = plus(at, [-Math.sin(bend) * step, -across * Math.cos(spread) * step, across * Math.sin(spread) * step])
      chain.push(at)
    })
    return chain
  })
  return [...fingers, shape.thumb]
}

const radii = (i: number): readonly number[] => {
  const knuckle = knuckles[i]
  return knuckle === undefined ? art.thumb : art.taper.map((share) => share * knuckle.at(-1)!)
}

const ring = Array.from({ length: art.ring }, (_, i) => (i / art.ring) * Math.PI * 2)

type HandPose = {
  readonly wrist: Placed
  readonly size: number
  readonly view: View
  readonly around?: Vec3 | undefined
}
type DrawnHand = Piece & { readonly front: readonly Stroke[] }

export function drawHand(hand: HandShape, side: Side, { wrist, size, view, around }: HandPose): DrawnHand {
  const mirror = side === "right" ? -1 : 1
  const sized = size * nearness(wrist.at, view)
  const world = ([x, y, z]: Vec3): Vec3 => plus(wrist.at, apply(wrist.turn, scaled([x * mirror, y, z], sized)))
  const seen = (p: Vec3) => project(world(p), view)
  const ball = (centre: Vec3, radius: number): readonly Flat[] => {
    const [x, y] = seen(centre)
    return ring.map((a): Flat => [x + Math.cos(a) * radius * sized, y + Math.sin(a) * radius * sized])
  }
  const chains = fingerChains(hand)
  const thumb = chains[knuckles.length]!
  const parts: { readonly depth: number; readonly stroke: Stroke }[] = []
  const named = `${side.charAt(0).toUpperCase()}${side.slice(1)} `
  const outline = (name: string, points: readonly Flat[], depth: number) =>
    parts.push({
      depth,
      stroke: { name: named + name, d: loop(evened(hull(points))), fill: "paper", stroke: "ink" },
    })
  const mean = (points: readonly Vec3[]) => points.reduce((sum, p) => sum + seen(p)[2], 0) / points.length
  const merged = shapes[hand].merged === true
  const fingers = chains.slice(0, knuckles.length)
  const fingerPoints = (chain: readonly Vec3[], i: number, from = 0) =>
    chain.slice(from).flatMap((p, j) => ball(p, radii(i)[j + from]!))
  outline(
    "palm",
    [
      ...palm.map((p): Flat => [seen(p)[0], seen(p)[1]]),
      ...ball(thumb[0]!, art.thenar[0]),
      ...ball(thumb[1]!, art.thenar[1]),
      ...(merged ? fingers.flatMap((chain, i) => fingerPoints(chain, i)) : []),
    ],
    mean(palm),
  )
  const names = ["index finger", "middle finger", "ring finger", "little finger", "thumb"]
  chains.forEach((chain, i) => {
    if (merged && i < knuckles.length) return
    const from = i === knuckles.length ? 1 : 0
    outline(names[i]!, fingerPoints(chain, i, from), mean(chain.slice(from + 1)))
  })
  const between: Stroke[] = merged
    ? fingers.slice(1).map((chain, i): Stroke => {
        const near = fingers[i]!
        const gap = (j: number): Flat => {
          const [a, b] = [seen(near[j]!), seen(chain[j]!)]
          return [(a[0] + b[0]) * f.middle, (a[1] + b[1]) * f.middle]
        }
        return { name: `${named}finger line`, d: curve(art.split.map(gap)), stroke: "ink" }
      })
    : []
  chains.slice(0, knuckles.length).forEach((chain, i) => {
    const curl = shapes[hand].fingers[i]![1]
    if (merged || curl < art.crease.curl) return
    const [jx, jy] = seen(chain[2]!)
    const [ax, ay] = seen(chain[1]!)
    const [dx, dy] = [ax - jx, ay - jy]
    const length = Math.hypot(dx, dy) || 1
    const reach = radii(i)[2]! * sized * art.crease.reach
    const [nx, ny] = [(-dy / length) * reach, (dx / length) * reach]
    parts.push({
      depth: mean(chain.slice(1)) + f.smallest,
      stroke: {
        name: `${named}knuckle`,
        d: curve([
          [jx + nx, jy + ny],
          [jx + dx * art.crease.bow, jy + dy * art.crease.bow],
          [jx - nx, jy - ny],
        ]),
        stroke: "ink",
      },
    })
  })
  const split = around === undefined ? Infinity : project(around, view)[2]
  const sorted = parts.toSorted((a, b) => a.depth - b.depth)
  const near = (depth: number) => depth > split
  const strokesOf = (front: boolean) => sorted.filter(({ depth }) => near(depth) === front).map(({ stroke }) => stroke)
  const lines = near(mean(palm)) ? { back: [], front: between } : { back: between, front: [] }
  return {
    depth: mean(palm),
    strokes: [...strokesOf(false), ...lines.back],
    front: [...strokesOf(true), ...lines.front],
  }
}
