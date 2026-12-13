import type { ShapeDef, Stroke } from "../shapes/index.js"

type Brush = (intensity: number, direction: number, variation: number) => readonly Stroke[]

export function motif(about: string, box: ShapeDef["box"], brush: Brush): ShapeDef {
  return {
    category: "elements",
    about,
    box,
    params: {
      intensity: { kind: "number", min: 0, max: 1, default: 0.5 },
      direction: { kind: "number", min: -1, max: 1, default: 0 },
      seed: { kind: "number", min: 0, max: 9999, default: 1 },
    },
    draw: ({ intensity, direction, seed }) => {
      const variation = -Math.cos(Number(seed) * 1.8)
      return brush(Number(intensity), Number(direction), variation)
    },
  }
}

export function paint(name: string, d: string, fill: Stroke["fill"] = "ink"): Stroke {
  return { name, d, fill }
}

export function warp(d: string, point: (x: number, y: number) => readonly [number, number]) {
  return d.replace(/(-?\d{1,2}(?:\.\d{1,2})?) (-?\d{1,2}(?:\.\d{1,2})?)/g, (_, x: string, y: string) =>
    point(Number(x), Number(y))
      .map((n) => Math.round(n * 100) / 100)
      .join(" "),
  )
}

export function bend(strokes: readonly Stroke[], point: (x: number, y: number) => readonly [number, number]) {
  return strokes.map((s) => ({ ...s, d: warp(s.d, point) }))
}
