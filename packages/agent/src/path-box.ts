import type { pathSegments, Point } from "@airdesign/doom"

export type Segment = ReturnType<typeof pathSegments>[number]
type Box = { x: number; y: number; w: number; h: number }
export type Path = { box: Box; d: string }

function extrema(p: number, q: number, r: number, s: number) {
  const a = -p + 3 * q - 3 * r + s
  const b = 2 * (p - 2 * q + r)
  const c = q - p
  const det = b * b - 4 * a * c
  const roots =
    Math.abs(a) < 1e-12
      ? b === 0
        ? []
        : [-c / b]
      : det < 0
        ? []
        : [(-b + Math.sqrt(det)) / (2 * a), (-b - Math.sqrt(det)) / (2 * a)]
  return roots
    .filter((t) => t > 0 && t < 1)
    .map((t) => {
      const u = 1 - t
      return u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * r + t * t * t * s
    })
}

export function bounds(segments: readonly Segment[]): Box | undefined {
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity
  let start = { x: 0, y: 0 }
  let prev = start
  for (const s of segments) {
    if (s.kind === "close") {
      prev = start
      continue
    }
    if (s.kind === "move") start = s.to
    else {
      const xs = s.kind === "cubic" ? extrema(prev.x, s.c1.x, s.c2.x, s.to.x) : []
      const ys = s.kind === "cubic" ? extrema(prev.y, s.c1.y, s.c2.y, s.to.y) : []
      x = Math.min(x, prev.x, s.to.x, ...xs)
      right = Math.max(right, prev.x, s.to.x, ...xs)
      y = Math.min(y, prev.y, s.to.y, ...ys)
      bottom = Math.max(bottom, prev.y, s.to.y, ...ys)
    }
    prev = s.to
  }
  const w = right - x,
    h = bottom - y
  return Number.isFinite(w + h) && (w > 0 || h > 0) ? { x, y, w, h } : undefined
}

export function normalized(segments: readonly Segment[], box = bounds(segments)): Path | undefined {
  if (!box) return
  const number = (v: number) => String(Math.round(v * 100000) / 100000).replace(/^(-?)0\./, "$1.")
  const p = (pt: Point) => number(box.w ? (pt.x - box.x) / box.w : 0) + " " + number(box.h ? (pt.y - box.y) / box.h : 0)
  const d = segments
    .map((s) => {
      if (s.kind === "close") return "Z"
      if (s.kind === "cubic") return "C" + p(s.c1) + " " + p(s.c2) + " " + p(s.to)
      return (s.kind === "move" ? "M" : "L") + p(s.to)
    })
    .join("")
  return { box, d }
}
