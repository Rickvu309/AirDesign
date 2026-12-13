import type { ShapeDef, Stroke } from "./shape-def.js"

const r = (value: number) => Math.round(value * 100) / 100
const pair = (x: number, y: number) => String(r(x)) + " " + String(r(y))

export function ribbon(points: readonly (readonly [number, number, number])[]): string {
  const side = (sign: number) =>
    points.map(([x, y, w], i) => {
      const [ax, ay] = points[Math.max(i - 1, 0)]!
      const [bx, by] = points[Math.min(i + 1, points.length - 1)]!
      const length = Math.hypot(bx - ax, by - ay) || 1
      return pair(x - (sign * (by - ay) * w) / 2 / length, y + (sign * (bx - ax) * w) / 2 / length)
    })
  return "M" + side(1).join("L") + "L" + side(-1).reverse().join("L") + "Z"
}

const profile = { both: [1, 1], start: [1, 0], end: [0, 1], none: [0, 0] } as const

export const shapes: Readonly<Record<string, ShapeDef>> = {
  "ellipse-guide": {
    about: "A light construction ellipse with centre lines, for heads, eyes and cylinders",
    category: "construction",
    box: [100, 100],
    params: {
      ratio: { kind: "number", min: 0.1, max: 1, default: 0.6 },
      axes: { kind: "flag", default: true },
      weight: { kind: "number", min: 0.25, max: 6, default: 1.5 },
    },
    draw: ({ ratio, axes, weight }) => {
      const h = r(50 * Number(ratio))
      const width = Number(weight)
      const ring: Stroke = {
        name: "ellipse",
        d: "M-50 0A50 " + String(h) + " 0 1 0 50 0A50 " + String(h) + " 0 1 0 -50 0Z",
        stroke: "tone",
        width,
      }
      if (!axes) return [ring]
      return [
        ring,
        {
          name: "axes",
          d: "M-56 0L56 0M0 " + String(-h - 6) + "L0 " + String(h + 6),
          stroke: "tone",
          width: width / 2,
        },
      ]
    },
  },
  "tapered-line": {
    about: "One inked line that swells and tapers like a pen stroke, straight or bent",
    category: "construction",
    box: [100, 20],
    params: {
      weight: { kind: "number", min: 0.5, max: 16, default: 4 },
      bend: { kind: "number", min: -1, max: 1, default: 0 },
      taper: { kind: "choice", values: ["both", "start", "end", "none"], default: "both" },
    },
    draw: ({ weight, bend, taper }) => {
      const [start, end] = profile[taper as keyof typeof profile]
      const steps = 24
      const points = Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps
        const span = start && end ? 0.5 : 1
        const rise = start ? Math.sin((Math.PI / 2) * Math.min(1, t / span)) : 1
        const fall = end ? Math.sin((Math.PI / 2) * Math.min(1, (1 - t) / span)) : 1
        const swell = Math.sqrt(rise * fall)
        return [t * 100, 4 * t * (1 - t) * Number(bend) * 20, Math.max(swell, 0.04) * Number(weight)] as const
      })
      return [{ name: "line", d: ribbon(points), fill: "ink" }]
    },
  },
  "contour-guide": {
    about: "Cross-contour guide lines that wrap a round form, to show its volume",
    category: "construction",
    box: [100, 100],
    params: {
      count: { kind: "number", min: 2, max: 12, default: 5 },
      bend: { kind: "number", min: -1, max: 1, default: 0.35 },
      sides: { kind: "flag", default: true },
      weight: { kind: "number", min: 0.25, max: 6, default: 1.5 },
    },
    draw: ({ count, bend, sides, weight }) => {
      const lines = Math.round(Number(count))
      const rows = Array.from({ length: lines }, (_, i) => {
        const along = i / Math.max(lines - 1, 1)
        const y = -40 + 80 * along
        return "M" + pair(-50, y) + "Q" + pair(0, y + Number(bend) * 30 * (0.4 + 0.6 * along)) + " " + pair(50, y)
      })
      const contour: Stroke = { name: "contours", d: rows.join(""), stroke: "tone", width: Number(weight) }
      if (!sides) return [contour]
      return [{ name: "sides", d: "M-50 -48L-50 48M50 -48L50 48", stroke: "ink", width: Number(weight) * 1.5 }, contour]
    },
  },
}
