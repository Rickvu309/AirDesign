import { aspect, choice, emphasis, emphases, filled, picture, text } from "../../tree/index.js"
import { originBox, plotFrame, rowFrame, type TemplateNode } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"

export function markShare(
  ratio: number,
  lean: number,
  squareShare = 1,
  roomRatio = 2,
): { readonly w: number; readonly h: number } {
  const weight = Math.min(1, (ratio / roomRatio ** 2) ** lean)
  const w = (weight * squareShare * Math.sqrt(ratio)) / roomRatio
  const h = (weight * squareShare) / Math.sqrt(ratio)
  const shrink = Math.min(1, 1 / w, 1 / h)
  return { w: w * shrink, h: h * shrink }
}

const muted = { filters: { saturation: -1 } } as const

export const logo = definePart({
  name: "logo",
  group: "media",
  tier: "simple",
  props: {
    name: text("Logo"),
    company: filled("Northwind", "the company's name"),
    picture: picture(),
    ratio: aspect(1),
    align: choice(["center", "left"], "center"),
    on: choice(["plate", "slide"], "plate"),
    size: choice(["regular", "large"], "regular"),
    padding: choice(["none", "regular", "tight"], "none"),
    emphasis,
  },
  variants: emphases,
  settings: {
    boxes: {
      regular: { w: "{part.logo.width}", h: "{part.logo.size}" },
      large: { w: "{part.logo.large.w}", h: "{part.logo.large.h}" },
    },
    lean: "{part.logo.lean}",
    plate: "{part.logo.plate.fill}",
    plateRadius: "{part.logo.plate.radius}",
    plateInset: "{part.logo.plate.inset}",
    outline: "accent1",
    outlineWeight: "{part.logo.plate.outline}",
    plateInks: {
      default: "{part.logo.plate.ink}",
      emphasised: "{part.logo.plate.ink}",
      muted: "{part.logo.plate.inkMuted}",
    },
    outerPadding: {
      x: "{part.logo.padding.x}",
      regular: "{part.logo.padding.y}",
      tight: "{part.logo.padding.tight}",
    },
  },
  build: (
    { name, company, picture, ratio, align, on, size, padding, emphasis },
    { boxes, lean, plate, plateRadius, plateInset, plateInks, outline, outlineWeight, outerPadding },
    _content,
    kit,
  ) => {
    const plated = on === "plate"
    const logoName = padding === "none" ? name : `${name} logo`
    const box = boxes[size]
    const inset = plated ? kit.number(plateInset) : 0
    const room = { w: kit.number(box.w) - inset * 2, h: kit.number(box.h) - inset * 2 }
    const leanBy = kit.number(lean)
    const share =
      size === "large" ? markShare(ratio, leanBy, (room.h - inset) / room.h, room.w / room.h) : markShare(ratio, leanBy)
    const left = align === "left" ? 0 : (1 - share.w) / 2
    const top = (1 - share.h) / 2
    const mark: TemplateNode =
      picture === ""
        ? textLayer(
            { name: `${logoName} name`, text: company, emphasis: plated ? "default" : emphasis, align },
            {
              style: "label",
              bold: true,
              alignV: "center",
              fill: true,
              ...(plated ? { color: plateInks[emphasis] } : {}),
            },
          )
        : {
            type: "shape",
            name: `${logoName} mark`,
            props: {
              geometry: { kind: "rect" },
              plot: { x: [left, left + share.w], y: [top, top + share.h] },
              fills: [{ kind: "image", asset: picture, fit: "fit", ...(emphasis === "muted" ? muted : {}) }],
            },
          }
    const drawn = plotFrame(
      logoName,
      {
        box: originBox(box.w, box.h),
        sizing: { w: "fixed", h: "fixed" },
        ...(plated ? { radius: plateRadius, fills: [{ kind: "solid", color: plate }] } : {}),
        ...(plated && emphasis === "emphasised"
          ? {
              strokes: [{ kind: "solid", color: { var: outline } }],
              stroke: { weight: outlineWeight, align: "inside", dash: "solid" },
            }
          : {}),
        x: { kind: "linear", min: 0, max: 1 },
        y: { kind: "linear", min: 0, max: 1 },
        ...(plated ? { padding: { t: plateInset, r: plateInset, b: plateInset, l: plateInset } } : {}),
      },
      [mark],
    )
    if (padding === "none") return drawn
    const x = size === "large" ? kit.number(plateInset) / 2 : outerPadding.x
    const y = outerPadding[padding]
    return rowFrame(
      name,
      { sizing: { w: "hug", h: "hug" }, padding: { t: y, r: x, b: y, l: x }, align: "center-center" },
      [drawn],
    )
  },
})
