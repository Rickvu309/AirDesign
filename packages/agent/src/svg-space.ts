import type { Refuser } from "./svg-sheet.js"
import { fittedView } from "./svg-values.js"

export type Placement = {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly tall: number
}

const sides = ["x", "y", "w", "h"]
const object = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)

export function placement(at: Refuser, viewBox: unknown, box: unknown, aspect?: string): Placement {
  if (viewBox === undefined && box === undefined) return { x: 0, y: 0, scale: 1, tall: 1 }
  if (
    !Array.isArray(viewBox) ||
    viewBox.length !== 4 ||
    !viewBox.every(Number.isFinite) ||
    viewBox[2] <= 0 ||
    viewBox[3] <= 0
  )
    return at.refuse(
      "field",
      "To fit the drawing, give viewBox as [x, y, width, height] with positive width and height.",
      "viewBox",
    )
  if (
    !object(box) ||
    Object.keys(box).some((key) => !sides.includes(key)) ||
    !sides.every((k) => Number.isFinite(box[k]))
  )
    return at.refuse("field", "Give the destination box as {x, y, w, h}.", "box")
  const { x, y, w, h } = box as Record<"x" | "y" | "w" | "h", number>
  if (w <= 0 || h <= 0) return at.refuse("field", "Give the destination box a positive width and height.", "box")
  const [left, top, width, height] = viewBox
  const [scale, , , tall, across, down] = fittedView(aspect, { x: left, y: top, w: width, h: height }, { w, h })
  return { x: x + across, y: y + down, scale, tall }
}
