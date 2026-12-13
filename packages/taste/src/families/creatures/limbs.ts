import type { Paint } from "../shapes/index.js"
import { moved, taper, type Move, type Pen, type Spot } from "./ink.js"

const two = (n: number) => Math.round(n * 100) / 100
const at = ([x, y]: Spot) => two(x) + " " + two(y)

export function along(points: readonly Spot[], count: number): Spot[] {
  const lengths = [0]
  for (let i = 1; i < points.length; i++)
    lengths.push(lengths[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]))
  const total = lengths[lengths.length - 1]!
  return Array.from({ length: count }, (_, k) => {
    const want = (total * k) / Math.max(count - 1, 1)
    let i = 1
    while (i < points.length - 1 && lengths[i]! < want) i++
    const span = lengths[i]! - lengths[i - 1]! || 1
    const f = (want - lengths[i - 1]!) / span
    const a = points[i - 1]!,
      b = points[i]!
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] as const
  })
}

const normal = (a: Spot, b: Spot): Spot => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
}

export function fur(points: readonly Spot[], count: number, depth: number, random: () => number, lean = 0.3) {
  const p = along(points, count * 2 + 1)
  let d = "M" + at(p[0]!)
  for (let i = 1; i < p.length - 1; i += 2) {
    const a = p[i - 1]!,
      b = p[i + 1]!,
      c = p[i]!
    const [nx, ny] = normal(a, b)
    const k = depth * (0.6 + random() * 0.7)
    const tip: Spot = [c[0] + nx * k + (b[0] - a[0]) * lean, c[1] + ny * k + (b[1] - a[1]) * lean]
    const bow: Spot = [(a[0] + c[0]) / 2 + nx * k * 0.55, (a[1] + c[1]) / 2 + ny * k * 0.55]
    d += "Q" + at(bow) + " " + at(tip) + "Q" + at(c) + " " + at(b)
  }
  return d
}

export function bristle(spine: readonly Spot[], width: number, depth: number, random: () => number) {
  const p = along(spine, 12)
  const side = (k: number) =>
    p.map((c, i) => {
      const [nx, ny] = normal(p[Math.max(i - 1, 0)]!, p[Math.min(i + 1, p.length - 1)]!)
      const w = (width / 2) * (1 - (i / (p.length - 1)) * 0.55) * k
      return [c[0] + nx * w, c[1] + ny * w] as const
    })
  const tip = p[p.length - 1]!,
    [nx, ny] = normal(p[p.length - 2]!, tip)
  const end: Spot = [tip[0] - ny * depth * 0.4, tip[1] + nx * depth * 0.4]
  return (
    fur(side(1), 6, depth, random, 0.2) +
    "Q" +
    at(end) +
    " " +
    at(side(-1)[p.length - 1]!) +
    fur(side(-1).reverse(), 6, depth, random, 0.2).replace(/^M[^Q]*/, "") +
    "Z"
  )
}

export function limb(pen: Pen, name: string, points: readonly Spot[], width: number, paint: Paint, foot = 1) {
  pen.body(name, taper(points, width, 0.95, 0.62), paint, 1.7)
  const [x, y] = points[points.length - 1]!
  const [px] = points[points.length - 2]!
  const s = (width / 10) * foot,
    dir = x >= px ? 1 : -1
  const paw = moved("M-5 1Q-6 -4 0 -4Q7 -4 7 1Q7 3 4 3L-3 3Q-5 3 -5 1Z", (a, b) => [x + a * s * dir, y + b * s])
  pen.body(name + " paw", paw, paint, 1.5)
  pen.line(
    name + " toes",
    moved("M0 0.5L0 3M3.5 0.5L3.5 3", (a, b) => [x + a * s * dir, y + b * s]),
    0.6,
    paint === "ink" ? "paper" : "ink",
  )
}

function rings(pen: Pen, name: string, points: readonly Spot[], width: number, count: number, paint: Paint) {
  const p = along(points, count + 2).slice(1, -1)
  const q = along(points, count + 2)
  pen.fill(
    name,
    p
      .map((c, i) => {
        const [nx, ny] = normal(q[i]!, q[i + 2]!)
        const w = width * 0.5 * (1 - (i / count) * 0.4)
        return taper(
          [
            [c[0] - nx * w, c[1] - ny * w],
            [c[0], c[1]],
            [c[0] + nx * w * 0.6, c[1] + ny * w * 0.6],
          ],
          width * 0.28,
        )
      })
      .join(""),
    paint,
  )
}

export function tail(pen: Pen, points: readonly Spot[], width: number, paint: Paint, striped: boolean) {
  pen.body("Tail", taper(points, width, 0.85, 0.55), paint, 1.8)
  if (striped) rings(pen, "Tail rings", points, width, 5, "ink")
}

export const through = (move: Move) => (points: readonly Spot[]) => points.map(([x, y]) => move(x, y))
