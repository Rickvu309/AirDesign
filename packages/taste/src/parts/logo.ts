import { aspect, choice, emphasis, emphases, filled, picture, text } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

const boxAspect = 2

export function markShare(ratio: number): { readonly w: number; readonly h: number } {
  const w = Math.sqrt(ratio) / boxAspect
  const h = 1 / Math.sqrt(ratio)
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
    plate: "{part.logo.plate.fill}",
    plateRadius: "{part.logo.plate.radius}",
    plateInset: "{part.logo.plate.inset}",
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
    { boxes, plate, plateRadius, plateInset, plateInks, outerPadding },
  ) => {
    const plated = on === "plate"
    const logoName = padding === "none" ? name : `${name} logo`
    const share = markShare(ratio)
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
    const drawn: TemplateNode = {
      type: "frame",
      name: logoName,
      props: {
        box: { x: 0, y: 0, w: boxes[size].w, h: boxes[size].h, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        ...(plated ? { radius: plateRadius, fills: [{ kind: "solid", color: plate }] } : {}),
        layout: {
          mode: "plot",
          x: { kind: "linear", min: 0, max: 1 },
          y: { kind: "linear", min: 0, max: 1 },
          padding: plated ? { t: plateInset, r: plateInset, b: plateInset, l: plateInset } : { t: 0, r: 0, b: 0, l: 0 },
        },
      },
      children: [mark],
    }
    if (padding === "none") return drawn
    const { x } = outerPadding
    const y = outerPadding[padding]
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: { mode: "row", gap: 0, padding: { t: y, r: x, b: y, l: x }, align: "center-center" },
      },
      children: [drawn],
    }
  },
})
