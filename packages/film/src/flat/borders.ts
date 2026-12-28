import { ellipsePath, type Resolved, roundedRectPath } from "@airdesign/doom"

export function borderAlong({ box: { w, h }, radius, stroke, strokes }: Resolved, shape: string, width: number) {
  if (stroke === null || stroke.align === "center" || stroke.dash !== "solid") return null
  if (strokes.some(({ kind }) => kind !== "solid")) return null
  const inset = stroke.align === "inside" ? width / 2 : -width / 2
  const [across, down] = [w - 2 * inset, h - 2 * inset]
  if (across <= 0 || down <= 0) return null
  if (shape === ellipsePath(w, h) && (w === h || width * 10 <= Math.min(w, h)))
    return { d: ellipsePath(across, down), inset }
  if (shape !== roundedRectPath(w, h, radius)) return null
  const most = Math.min(w, h) / 2
  const corners = radius.map((corner) => (corner <= 0 ? 0 : Math.min(corner, most) - inset))
  if (corners.some((corner, at) => corner <= 0 && radius[at]! > 0)) return null
  const [a, b, c, d] = corners
  return { d: roundedRectPath(across, down, [a!, b!, c!, d!]), inset }
}
