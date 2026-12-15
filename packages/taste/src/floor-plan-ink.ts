import type { Point } from "./floor-plan-input.js"

export const paper = "background",
  shade = "background2",
  ink = "text",
  edge = "text+26",
  fine = "text+43",
  wood = "accent3+62",
  accent = "accent1"
export const round = (value: number) => Math.round(value * 1000) / 1000
export const data = (points: Point[], close = false) =>
  points.map(([x, y], i) => (i ? "L" : "M") + String(round(x)) + " " + String(round(y))).join("") + (close ? "Z" : "")

export function frame({ at: [x, y], turn }: { at: Point; turn: number }) {
  const a = (turn * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a)
  return (u: number, v: number): Point => [x + c * u - s * v, y + c * v + s * u]
}

export type Frame = ReturnType<typeof frame>
type Path = { d: string; fill: string; stroke: string; strokeWidth?: number; dash?: string }
export type Label = { x: number; y: number; text: string; turn?: number }

export function drawing() {
  const paths: Path[] = [],
    labels: Label[] = []
  function paint(d: string, fill: string, stroke = "none", strokeWidth?: number, dash?: string) {
    paths.push({ d, fill, stroke, ...(strokeWidth ? { strokeWidth } : {}), ...(dash ? { dash } : {}) })
  }
  function line(a: Point, b: Point, stroke = edge, width = 0.015) {
    paint(data([a, b]), "none", stroke, width)
  }
  function local(at: Frame) {
    function path(points: Point[], stroke = edge, width = 0.015, dash?: string) {
      paint(data(points.map((p) => at(...p))), "none", stroke, width, dash)
    }
    function shape(points: Point[], fill = paper, stroke = edge, width = 0.017) {
      paint(
        data(
          points.map((p) => at(...p)),
          true,
        ),
        fill,
        stroke,
        width,
      )
    }
    function rect(x: number, y: number, w: number, h: number, fill = paper) {
      shape(
        [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ],
        fill,
      )
    }
    function oval(x: number, y: number, w: number, h: number, fill = paper, stroke = edge, width = 0.017) {
      shape(
        Array.from({ length: 28 }, (_, i) => [
          x + Math.cos((i * Math.PI) / 14) * w,
          y + Math.sin((i * Math.PI) / 14) * h,
        ]),
        fill,
        stroke,
        width,
      )
    }
    return { path, shape, rect, oval }
  }
  return { paths, labels, local, line, paint }
}

export type Drawing = ReturnType<typeof drawing>
