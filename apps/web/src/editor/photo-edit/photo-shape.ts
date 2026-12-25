import type { PhotoMark } from "@airdesign/catalog"
import type { Point } from "@/editing/slide-geometry"

type Size = { readonly width: number; readonly height: number }

const softEdge = 2
const pointsMost = 400
const precision = 100_000

export function innerShare({ width: w, height: h }: Size, degrees: number): number {
  const angle = (Math.abs(degrees) * Math.PI) / 180
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  return Math.min(w / (w * cos + h * sin), h / (w * sin + h * cos))
}

export function turnedGrowth(natural: Size, degrees: number): number {
  if (degrees === 0) return 1
  return natural.width / Math.floor(natural.width * innerShare(natural, degrees) - softEdge)
}

const tidy = (value: number) => Math.min(1, Math.max(0, Math.round(value * precision) / precision))

export function onOriginal({ x, y }: Point, natural: Size, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  const share = innerShare(natural, degrees)
  const [dx, dy] = [(x - 0.5) * natural.width * share, (y - 0.5) * natural.height * share]
  return {
    x: tidy((cos * dx + sin * dy) / natural.width + 0.5),
    y: tidy((cos * dy - sin * dx) / natural.height + 0.5),
  }
}

export type Stroke = { readonly width: number; readonly points: readonly Point[] }

function thinned(points: readonly Point[], step: number): readonly Point[] {
  const kept: Point[] = []
  for (const [at, point] of points.entries()) {
    const last = kept.at(-1)
    if (last === undefined || at === points.length - 1 || Math.hypot(point.x - last.x, point.y - last.y) >= step)
      kept.push(point)
  }
  if (kept.length <= pointsMost) return kept
  const stride = (kept.length - 1) / (pointsMost - 1)
  return Array.from({ length: pointsMost }, (_, at) => kept[Math.round(at * stride)]!)
}

export function markOf({ width, points }: Stroke, shown: Size, natural: Size, degrees: number): PhotoMark {
  const share = innerShare(natural, degrees)
  const across = (width / shown.width) * natural.width * share
  return {
    width: Math.max(1 / precision, tidy(across / Math.max(natural.width, natural.height))),
    points: thinned(points, width / 6).map(({ x, y }) => {
      const at = onOriginal({ x: x / shown.width, y: y / shown.height }, natural, degrees)
      return [at.x, at.y] as const
    }),
  }
}
