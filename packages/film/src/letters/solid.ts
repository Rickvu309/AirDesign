import { combinePaths, pathSegments } from "@airdesign/doom"
import { type BufferGeometry, ExtrudeGeometry, type Shape, ShapePath, ShapeUtils } from "three"
import type { Glyph } from "./letters.js"

export const letterDepth = 0.2

const parts = 1000
const closeness = 0.4

export function shapesOf({ steps }: Glyph) {
  const drawn = steps.map(({ type, values }) => `${type}${values.map((value) => value * parts).join(" ")}`).join("")
  const path = new ShapePath()
  for (const step of pathSegments(combinePaths("union", [drawn], closeness))) {
    if (step.kind === "close") continue
    const { x, y } = step.to
    if (step.kind === "cubic") {
      const { c1, c2 } = step
      path.bezierCurveTo(c1.x / parts, c1.y / parts, c2.x / parts, c2.y / parts, x / parts, y / parts)
    } else if (step.kind === "move") path.moveTo(x / parts, y / parts)
    else path.lineTo(x / parts, y / parts)
  }
  return path.toShapes()
}

const curves = 12

function areaOf(shapes: readonly Shape[]): number {
  const around = (points: Parameters<typeof ShapeUtils.area>[0]) => Math.abs(ShapeUtils.area(points))
  return shapes.reduce((sum, each) => {
    const { shape, holes } = each.extractPoints(curves)
    return sum + around(shape) - holes.reduce((all, hole) => all + around(hole), 0)
  }, 0)
}

function filling(body: BufferGeometry): number {
  const { array } = body.getAttribute("position")
  let six = 0
  for (let at = 0; at < array.length; at += 9) {
    const [a, b, c, d, e, f, g, h, i] = array.slice(at, at + 9) as unknown as number[] as Nine
    six += a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  }
  return six / 6
}
type Nine = [number, number, number, number, number, number, number, number, number]

const cut = (shapes: Shape[], edge: number): BufferGeometry =>
  new ExtrudeGeometry(shapes, {
    depth: letterDepth - 2 * edge,
    bevelEnabled: edge > 0,
    bevelThickness: edge,
    bevelSize: edge,
    bevelOffset: -edge,
    bevelSegments: 4,
    curveSegments: curves,
  }).translate(0, 0, edge)

export function solidLetter(glyph: Glyph): BufferGeometry | null {
  const shapes = shapesOf(glyph)
  if (shapes.length === 0) return null
  const most = areaOf(shapes) * letterDepth * 1.002
  for (const share of [1, 0.6, 0.35]) {
    const body = cut(shapes, glyph.edge * share)
    if (filling(body) <= most) return body
    body.dispose()
  }
  return cut(shapes, 0)
}
