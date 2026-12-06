import * as doom from "@airdesign/doom"
import { type Content, num } from "./content.js"

type Line = Extract<NonNullable<doom.Resolved["geometry"]>, { kind: "line" }>
type Point = { readonly x: number; readonly y: number }

const kappa = 0.5522847498

export function circleOps({ x, y }: Point, r: number): string {
  const k = r * kappa
  const c = (...values: number[]) => `${values.map(num).join(" ")} c`
  return [
    `${num(x + r)} ${num(y)} m`,
    c(x + r, y + k, x + k, y + r, x, y + r),
    c(x - k, y + r, x - r, y + k, x - r, y),
    c(x - r, y - k, x - k, y - r, x, y - r),
    c(x + k, y - r, x + r, y - k, x + r, y),
    "h",
  ].join(" ")
}

const polyline = (points: readonly Point[]) =>
  points.map(({ x, y }, at) => `${num(x)} ${num(y)} ${at === 0 ? "m" : "l"}`).join(" ")

export function paintArrowheads(content: Content, line: Line, weight: number, color: doom.Hex): void {
  line.arrows.forEach((kind, end) => {
    if (kind === "none") return
    const points = end === 0 ? line.points : line.points.toReversed()
    const [tip] = points
    const next = points.find((point) => tip !== undefined && (point.x !== tip.x || point.y !== tip.y))
    if (tip === undefined || next === undefined) return
    const length = Math.hypot(tip.x - next.x, tip.y - next.y)
    const cos = (tip.x - next.x) / length
    const sin = (tip.y - next.y) / length
    const head = doom.arrowhead(kind, weight)
    const { x: rx, y: ry } = head.ref
    content.saved(() => {
      content
        .transform([cos, sin, -sin, cos, tip.x - (rx * cos - ry * sin), tip.y - (rx * sin + ry * cos)])
        .fillColor(color)
        .strokeColor(color)
      if (head.kind === "circle") {
        content.op(`${circleOps(head.center, head.radius)} f`)
        return
      }
      content.op(`${num(head.stroke)} w 1 J 1 j`)
      if (head.kind === "cardinality") {
        const ring = head.ring === undefined ? "" : ` ${circleOps(head.ring.center, head.ring.radius)}`
        content.op(`${head.paths.map(polyline).join(" ")}${ring} S`)
        return
      }
      content.op(`${polyline(head.points)}${head.kind === "triangle" ? " h B" : " S"}`)
    })
  })
}
