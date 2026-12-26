import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from "three"
import type { Point, Shape } from "./outline.js"

type Raising = {
  readonly shapes: readonly Shape[]
  readonly high: number
  readonly round: number
  readonly index: number
}

const still = new Vector2()
const crease = 0.72
const longestMitre = 1.7
const sideInset = 1.4

type Corner = {
  readonly at: Vector2
  readonly in: Vector2
  readonly before: Vector2
  readonly after: Vector2
}

function cornersOf(loop: readonly Point[], hole: boolean): Corner[] {
  const points = loop.map(([x, y]) => new Vector2(x, y))
  const ring = ShapeUtils.isClockWise(points) === hole ? points : points.toReversed()
  const outward = ring.map((point, at) => {
    const along = ring[(at + 1) % ring.length]!.clone().sub(point).normalize()
    return new Vector2(along.y, -along.x)
  })
  return ring.map((at, index) => {
    const [before, after] = [outward[(index + ring.length - 1) % ring.length]!, outward[index]!]
    const both = before.clone().add(after)
    const long = both.length()
    if (long < 1e-3) return { at, in: new Vector2(), before, after }
    both.divideScalar(long)
    const smooth = before.dot(after) > crease
    const inward = both.clone().multiplyScalar(-Math.min(longestMitre, 1 / Math.max(0.3, both.dot(after))))
    return { at, in: inward, before: smooth ? both : before, after: smooth ? both : after }
  })
}

const steps = (high: number, round: number) =>
  [
    { inset: 0, up: 0, out: 1 },
    { inset: 0, up: high - round, out: 1 },
    { inset: 0.29 * round, up: high - 0.29 * round, out: 0.71 },
    { inset: round, up: high, out: 0 },
  ] as const

function dense(loop: readonly Point[], most: number): Point[] {
  return loop.flatMap(([x, y], at): Point[] => {
    const [toX, toY] = loop[(at + 1) % loop.length]!
    const parts = Math.max(1, Math.ceil(Math.hypot(toX - x, toY - y) / most))
    return Array.from({ length: parts }, (_, step): Point => {
      const share = step / parts
      return [x + (toX - x) * share, y + (toY - y) * share]
    })
  })
}

type Triangle = readonly [Vector2, Vector2, Vector2]

function split(triangle: Triangle, most: number, into: (triangle: Triangle) => void) {
  const waiting = [triangle]
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
    const [a, b, c] = next
    const [first, second, third] = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)]
    const longest = Math.max(first, second, third)
    if (longest <= most) into(next)
    else if (longest === first) {
      const middle = a.clone().lerp(b, 0.5)
      waiting.push([a, middle, c], [middle, b, c])
    } else if (longest === second) {
      const middle = b.clone().lerp(c, 0.5)
      waiting.push([a, b, middle], [a, middle, c])
    } else {
      const middle = c.clone().lerp(a, 0.5)
      waiting.push([a, b, middle], [middle, b, c])
    }
  }
}

export function raised(all: readonly Raising[], most = Infinity): BufferGeometry {
  const places: number[] = []
  const normals: number[] = []
  const picks: number[] = []
  const pieces: number[] = []
  for (const { shapes, high, round, index } of all) {
    const rows = steps(high, round)
    const put = (
      at: Vector2,
      inward: Vector2,
      inset: number,
      up: number,
      facing: Vector2,
      out: number,
      pick: number,
    ) => {
      places.push(at.x + inward.x * inset, up, at.y + inward.y * inset)
      normals.push(facing.x * out, Math.sqrt(1 - out * out), facing.y * out)
      picks.push(at.x + inward.x * pick, at.y + inward.y * pick)
      pieces.push(index)
    }
    for (const { around, holes } of shapes) {
      const rings = [cornersOf(dense(around, most), false), ...holes.map((hole) => cornersOf(dense(hole, most), true))]
      for (const ring of rings)
        for (const [at, from] of ring.entries()) {
          const to = ring[(at + 1) % ring.length]!
          for (let row = 1; row < rows.length; row++) {
            const [low, top] = [rows[row - 1]!, rows[row]!]
            const corner = (which: Corner, facing: Vector2, { inset, up, out }: (typeof rows)[number]) =>
              put(which.at, which.in, inset, up, facing, out, Math.max(inset, Math.min(sideInset, round * 2)))
            corner(from, from.after, low)
            corner(from, from.after, top)
            corner(to, to.before, top)
            corner(from, from.after, low)
            corner(to, to.before, top)
            corner(to, to.before, low)
          }
        }
      const flat = rings.flat().map(({ at, in: inward }) => at.clone().addScaledVector(inward, round))
      const [outer, ...inner] = rings.map((ring) => ring.map(({ at }) => at)) as [Vector2[], ...Vector2[][]]
      for (const [a, b, c] of ShapeUtils.triangulateShape(outer, inner) as [number, number, number][])
        split([flat[a]!, flat[c]!, flat[b]!], most, (triangle) => {
          for (const at of triangle) put(at, still, 0, high, still, 0, 0)
        })
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(Float32Array.from(places), 3))
  geometry.setAttribute("normal", new BufferAttribute(Float32Array.from(normals), 3))
  geometry.setAttribute("pick", new BufferAttribute(Float32Array.from(picks), 2))
  geometry.setAttribute("piece", new BufferAttribute(Float32Array.from(pieces), 1))
  return geometry
}
