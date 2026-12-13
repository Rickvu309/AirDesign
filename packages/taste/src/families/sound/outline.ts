import { counts } from "../../tree/index.js"

type Flat = readonly [number, number]
export type Segment = { readonly kind: "M" | "L" | "Q" | "C" | "Z"; readonly points: readonly Flat[] }
export type Contour = readonly Segment[]
export type Affine = Readonly<Record<"xx" | "xy" | "yx" | "yy" | "dx" | "dy", number>>

const sizes: Readonly<Record<string, number>> = counts({ m: 1, l: 1, q: 2, c: 3, z: 0 })

export function contoursOf(d: string): readonly Contour[] {
  const contours: Segment[][] = []
  let pen: Flat = [0, 0]
  let start: Flat = [0, 0]
  for (const [, letter, list] of d.matchAll(/([MLQCZmlqcz])([^MLQCZmlqcz]*)/g)) {
    const lower = letter!.toLowerCase()
    const relative = letter !== letter!.toUpperCase()
    const values = (list!.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number)
    const kind = lower.toUpperCase() as Segment["kind"]
    if (kind === "Z") {
      contours.at(-1)?.push({ kind, points: [] })
      pen = start
      continue
    }
    const points = Array.from({ length: sizes[lower]! }, (_, at): Flat => {
      const [x, y] = [values[at * 2]!, values[at * 2 + 1]!]
      return relative ? [pen[0] + x, pen[1] + y] : [x, y]
    })
    if (kind === "M") {
      contours.push([])
      start = points[0]!
    }
    contours.at(-1)!.push({ kind, points })
    pen = points.at(-1)!
  }
  return contours
}

const turned = (by: Affine, [x, y]: Flat): Flat => [by.xx * x + by.yx * y + by.dx, by.xy * x + by.yy * y + by.dy]

export const joined = (outer: Affine, inner: Affine): Affine => ({
  xx: outer.xx * inner.xx + outer.yx * inner.xy,
  xy: outer.xy * inner.xx + outer.yy * inner.xy,
  yx: outer.xx * inner.yx + outer.yx * inner.yy,
  yy: outer.xy * inner.yx + outer.yy * inner.yy,
  dx: outer.xx * inner.dx + outer.yx * inner.dy + outer.dx,
  dy: outer.xy * inner.dx + outer.yy * inner.dy + outer.dy,
})

const facts = counts({ halfTurn: 180, hundredths: 100 })
const radians = (degrees: number) => (degrees * Math.PI) / facts.halfTurn

export const moved = (dx: number, dy: number): Affine => ({ xx: 1, xy: 0, yx: 0, yy: 1, dx, dy })
export const scaled = (by: number): Affine => ({ xx: by, xy: 0, yx: 0, yy: by, dx: 0, dy: 0 })
export const rotated = (degrees: number): Affine => {
  const [cos, sin] = [Math.cos(radians(degrees)), Math.sin(radians(degrees))]
  return { xx: cos, xy: sin, yx: -sin, yy: cos, dx: 0, dy: 0 }
}
export const sheared = (degrees: number): Affine => ({
  xx: 1,
  xy: 0,
  yx: -Math.tan(radians(degrees)),
  yy: 1,
  dx: 0,
  dy: 0,
})

const figure = (value: number) => String(Math.round(value * facts.hundredths) / facts.hundredths)

export const placed = (contours: readonly Contour[], by: Affine): readonly Contour[] =>
  contours.map((contour) => contour.map(({ kind, points }) => ({ kind, points: points.map((at) => turned(by, at)) })))

export const pathOf = (contours: readonly Contour[], at: (point: Flat) => Flat = (point) => point): string =>
  contours
    .flatMap((contour) =>
      contour.map(
        ({ kind, points }) =>
          kind +
          points
            .map(at)
            .map(([x, y]) => `${figure(x)} ${figure(y)}`)
            .join(" "),
      ),
    )
    .join("")

export function boundsOf(contours: readonly Contour[]) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const contour of contours)
    for (const { points } of contour)
      for (const [x, y] of points)
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
  return { x0, y0, x1, y1 }
}
