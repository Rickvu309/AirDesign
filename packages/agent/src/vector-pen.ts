import { pens } from "@airdesign/taste"
import { markLayers, penLayers } from "./vector-path.js"

type Fields = Record<string, unknown>

export async function penDrawing(item: Fields, look: Fields) {
  const { pen, seed = 1, d, points, marks, between, target } = item
  if (typeof pen !== "string" || !Object.hasOwn(pens, pen))
    return "Choose a pen from " + Object.keys(pens).join(", ") + "."
  const profile = pens[pen as keyof typeof pens]
  const {
    stroke,
    strokeWidth = profile.width,
    fill,
    name,
    opacity = "opacity" in profile ? profile.opacity : undefined,
  } = look
  const inked = stroke === "none" ? undefined : stroke
  if (
    item.trace !== undefined ||
    item.tone !== undefined ||
    look.dash !== undefined ||
    look.fillStroke !== undefined ||
    (inked === undefined && (fill === undefined || fill === "none") && stroke !== undefined) ||
    typeof strokeWidth !== "number" ||
    !Number.isFinite(strokeWidth) ||
    strokeWidth <= 0 ||
    typeof seed !== "number" ||
    !Number.isSafeInteger(seed)
  )
    return "Use a pen on a solid stroke with a positive strokeWidth and an optional integer seed."
  const outline = await penLayers(d, points, marks as unknown[] | undefined, between, profile, strokeWidth, seed)
  if (!outline?.length) return "Give a visible path, points or marks. Split long strokes into shorter paths."
  const paint = { ...(name === undefined ? {} : { name }), ...(opacity === undefined ? {} : { opacity }) }
  const color: unknown = inked ?? (fill === "none" ? "text" : (fill ?? "text"))
  const layers = outline.map((layer) => ({ ...layer, paint: { ...paint, fill: color } }))
  if (inked !== undefined && fill !== undefined && fill !== "none") {
    const base =
      typeof d === "string"
        ? markLayers([d])
        : Array.isArray(marks) && typeof marks[0] === "string"
          ? markLayers(marks)
          : []
    if (!base.length) return "Give a separate path for the fill under these strokes."
    layers.unshift(...base.map((layer) => ({ ...layer, paint: { ...paint, fill } })))
  }
  if (target !== undefined && layers.length !== 1) return "Redraw the whole drawing when a pen needs several layers."
  return { layers, look: { stroke: "none" }, target }
}
