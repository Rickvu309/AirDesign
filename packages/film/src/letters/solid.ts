import { combinePaths, pathSegments } from "@airdesign/doom"
import { type BufferGeometry, ExtrudeGeometry, ShapePath } from "three"
import type { Glyph } from "./letters.js"

export const letterDepth = 0.2

const parts = 1000
const closeness = 0.4

function shapesOf({ steps }: Glyph) {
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

export function solidLetter(glyph: Glyph): BufferGeometry | null {
  const shapes = shapesOf(glyph)
  if (shapes.length === 0) return null
  const { edge } = glyph
  return new ExtrudeGeometry(shapes, {
    depth: letterDepth - 2 * edge,
    bevelEnabled: true,
    bevelThickness: edge,
    bevelSize: edge,
    bevelOffset: -edge,
    bevelSegments: 4,
    curveSegments: 12,
  }).translate(0, 0, edge)
}
