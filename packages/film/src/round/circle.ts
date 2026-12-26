import { circle as turn } from "../pose/numbers.js"
import {
  type Circle,
  type Edges,
  edgesOf,
  facing,
  type Levels,
  levelsOf,
  type Picture,
  shrunk,
  softened,
  within,
} from "./edges.js"
import { circleThrough, lineRound, outlineOf, type Point, pointsOn } from "./outline.js"
import { votedFor } from "./votes.js"

export type Found = Circle & { readonly sure: number; readonly edge: readonly number[] | null }

const across = 200
const narrowest = 110
const tries = 16
const angles = 72
const surely = 0.62

type Glance = { readonly edges: Edges; readonly levels: Levels; readonly slack: number; readonly trust: number }
type Judge = (circle: Circle) => number
type Judged = Circle & { readonly worth: number }

function rimSeen({ edges, levels, slack, trust }: Glance, { x, y, r }: Circle): number {
  const reach = Math.max(2, Math.round(r * slack))
  let [seen, inside, sum] = [0, 0, 0]
  for (let angle = 0; angle < angles; angle++) {
    const [right, under] = [Math.cos((angle / angles) * turn), Math.sin((angle / angles) * turn)]
    let best = 0
    let here = false
    for (let out = -reach; out <= reach; out++) {
      const [column, row] = [Math.round(x + (r + out) * right), Math.round(y + (r + out) * under)]
      if (!within(edges, column, row)) continue
      here = true
      const at = row * edges.wide + column
      if (facing(edges, at, right, under) <= 0.8) continue
      const power = Math.min(1, edges.power[at]! / levels.strong)
      best = Math.max(best, power * (1 - (0.35 * Math.abs(out)) / (reach + 1)))
    }
    if (here) inside++
    if (best > 0.35) seen++
    sum += best
  }
  const power = inside === 0 ? 0 : sum / inside
  return trust * (seen / angles) ** 1.5 * (0.35 + 0.65 * power) * Math.min(1, inside / angles + 0.1)
}

function judging(glances: readonly Glance[], { seen, wide, high }: ReturnType<typeof softened>): Judge {
  const round = (x: number, y: number, r: number) => {
    const sum = [0, 0, 0]
    let count = 0
    for (let at = 0; at < 40; at++) {
      const column = Math.round(x + r * Math.cos((at / 40) * turn))
      const row = Math.round(y + r * Math.sin((at / 40) * turn))
      if (column < 0 || row < 0 || column >= wide || row >= high) continue
      for (let part = 0; part < 3; part++) sum[part]! += seen[(row * wide + column) * 3 + part]!
      count++
    }
    return sum.map((part) => part / Math.max(1, count)) as [number, number, number]
  }
  return (circle) => {
    const { x, y, r } = circle
    const [inner, outer] = [round(x, y, r * 0.8), round(x, y, r * 1.22)]
    const apart = Math.hypot(inner[0] - outer[0], 1.6 * (inner[1] - outer[1]), 1.6 * (inner[2] - outer[2]))
    const off = Math.hypot(x / wide - 0.5, (y - high / 2) / wide) / 0.5
    const size = Math.min(1, r / (0.3 * Math.min(wide, high)))
    const line = Math.max(...glances.map((glance) => rimSeen(glance, circle)))
    return line * (0.5 + 0.5 * Math.min(1, apart / 40)) * (0.35 + 0.65 * size) * (1 - 0.35 * Math.min(1, off))
  }
}

const nudges = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const

function settled(judge: Judge, start: Judged): Judged {
  let best = start
  for (const step of [2, 1])
    for (let round = 0; round < 4; round++) {
      const { x, y, r } = best
      const before = best
      for (const [right, under, out] of nudges) {
        const near = { x: x + right * step, y: y + under * step, r: r + out * step }
        const worth = judge(near)
        if (worth > best.worth) best = { ...near, worth }
      }
      if (best === before) break
    }
  return best
}

function wholeThing(judged: readonly Judged[]): Judged {
  const first = judged[0]!
  return judged.reduce((best, circle) => {
    const apart = Math.hypot(circle.x - first.x, circle.y - first.y)
    const nearly = apart < 0.12 * circle.r ? 0.86 : 0.93
    const holds = apart + first.r < circle.r * 1.12
    return circle.r > best.r && circle.worth > nearly * first.worth && holds ? circle : best
  }, first)
}

const close = (one: Circle, other: Circle, moved: number, grown: number) =>
  Math.hypot(one.x - other.x, one.y - other.y) < moved * other.r && Math.abs(one.r / other.r - 1) < grown

function rimPoints(edges: Edges, { x, y, r }: Circle, { strong, weak }: Levels, slack: number): Point[] {
  const points: Point[] = []
  const reach = Math.max(2, slack * r)
  for (let angle = 0; angle < 180; angle++) {
    const [right, under] = [Math.cos((angle / 180) * turn), Math.sin((angle / 180) * turn)]
    let best = weak * 0.3
    let found: Point | null = null
    for (let out = -reach; out <= reach; out += 0.5) {
      const point = [x + (r + out) * right, y + (r + out) * under] as const
      const [column, row] = [Math.round(point[0]), Math.round(point[1])]
      if (!within(edges, column, row)) continue
      const at = row * edges.wide + column
      const power = Math.min(edges.power[at]!, strong * 4) * Math.max(0, facing(edges, at, right, under) - 0.5)
      const worth = power * (1 - (0.5 * Math.abs(out)) / reach)
      if (worth <= best) continue
      best = worth
      found = point
    }
    if (found !== null) points.push(found)
  }
  return points
}

function sharpened(edges: Edges, start: Circle, levels: Levels): Circle {
  let best = start
  for (const span of [0.16, 0.12, 0.08]) {
    const next = circleThrough(pointsOn(best, lineRound(edges, best, levels.strong, span)))
    if (next !== null && close(next, best, 0.2, 0.16)) best = next
  }
  for (const slack of [0.03, 0.015]) {
    const points = rimPoints(edges, best, levels, slack)
    if (points.length < 24) break
    const next = circleThrough(points)
    if (next !== null && close(next, best, 0.04, 0.04)) best = next
  }
  return best
}

export function circleIn(photo: Picture): Found | null {
  const { width, height } = photo
  const wide = width >= height ? across : Math.max(narrowest, Math.round((across * width) / height))
  const plane = shrunk(photo, wide)
  const blurred = softened(plane, 16)
  const glances = [
    { plane: softened(plane, 1), slack: 0.04, trust: 1 },
    { plane: blurred, slack: 0.09, trust: 0.85 },
  ].map(({ plane: seen, slack, trust }) => {
    const edges = edgesOf(seen)
    return { edges, levels: levelsOf(edges), slack, trust }
  })
  const tiny = edgesOf(softened(shrunk(photo, Math.round(wide * 0.45)), 4))
  const back = wide / tiny.wide
  const guesses = [
    ...glances.flatMap(({ edges, levels }) => votedFor(edges, levels, 40)),
    ...votedFor(tiny, levelsOf(tiny), 24).map(({ x, y, r }) => ({ x: x * back, y: y * back, r: r * back })),
  ]
  if (guesses.length === 0) return null
  const judge = judging(glances, blurred)
  const byWorth = (one: Judged, other: Judged) => other.worth - one.worth
  const judged = guesses
    .map(({ x, y, r }) => ({ x, y, r, worth: judge({ x, y, r }) }))
    .sort(byWorth)
    .slice(0, tries)
    .map((circle) => settled(judge, circle))
    .sort(byWorth)
  const top = wholeThing(judged)
  const { levels } = glances[0]!
  const large = Math.min(width, Math.round(Math.max(wide, Math.min(900, (150 / top.r) * wide))))
  const edges = edgesOf(softened(shrunk(photo, large), 1))
  const more = large / wide
  const circle = sharpened(edges, { x: top.x * more, y: top.y * more, r: top.r * more }, levels)
  return {
    x: circle.x / large,
    y: circle.y / large,
    r: circle.r / large,
    sure: Math.min(1, top.worth / surely),
    edge: outlineOf(edges, circle, levels.strong),
  }
}
