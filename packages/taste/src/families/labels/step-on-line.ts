import type { Kit } from "../../parts/index.js"
import type { PartNode } from "../../tree/index.js"

type Step = {
  readonly name: string
  readonly number: number
  readonly at: { readonly x: number; readonly y: number }
  readonly leg: "level" | "upright"
  readonly open?: "left" | "right"
  readonly action?: string
  readonly protocol?: string
  readonly on?: "page" | "field"
}

const placed = (x: number, y: number, w: number, h: number) => ({
  absolute: true,
  box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
})

export function stepOnLine(
  kit: Kit,
  { name, number, at, leg, open = "right", action = "", protocol = "", on = "page" }: Step,
): readonly PartNode[] {
  const side = kit.number(String(number).length > 1 ? "{part.marker-number.step.wide}" : "{part.marker-number.step}")
  const ring = kit.number("{part.marker-number.step.ring}")
  const clear = side / 2 + ring + ring
  const beside = kit.number("{part.marker-number.step}")
  const words = (suffix: string, text: string, size: "small" | "caption", above: boolean) => {
    if (text.trim() === "") return []
    const { w, h } = kit.labelSize(text, size === "small" ? "label" : "caption")
    const level = leg === "level"
    const left = level ? at.x - w / 2 : open === "right" ? at.x + beside : at.x - beside - w
    const align = level ? "center" : open === "right" ? "left" : "right"
    const top = level ? (above ? at.y - clear - h : at.y + clear) : above ? at.y - h : at.y
    const emphasis = size === "caption" ? "muted" : "default"
    return [
      kit.part(
        "label",
        { name: `${name} ${suffix}`, text, size, align, fit: "hug", emphasis },
        placed(left, top, w, h),
      ),
    ]
  }
  return [
    kit.part(
      "marker-number",
      { name, number, treatment: "step", on },
      placed(at.x - side / 2, at.y - side / 2, side, side),
    ),
    ...words("action", action, "small", true),
    ...words("protocol", protocol, "caption", false),
  ]
}
