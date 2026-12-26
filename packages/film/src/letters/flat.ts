import type { Glyph } from "./letters.js"

const held = new WeakMap<Glyph, Path2D>()

export function pathOf(glyph: Glyph): Path2D {
  const found = held.get(glyph)
  if (found !== undefined) return found
  const path = new Path2D()
  for (const { type, values } of glyph.steps) {
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = values
    if (type === "M") path.moveTo(a, b)
    else if (type === "L") path.lineTo(a, b)
    else if (type === "Q") path.quadraticCurveTo(a, b, c, d)
    else if (type === "C") path.bezierCurveTo(a, b, c, d, e, f)
    else path.closePath()
  }
  held.set(glyph, path)
  return path
}
