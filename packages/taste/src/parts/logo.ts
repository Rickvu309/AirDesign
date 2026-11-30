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
    emphasis,
  },
  variants: emphases,
  settings: { size: "{part.logo.size}", width: "{part.logo.width}" },
  build: ({ name, company, picture, ratio, align, emphasis }, { size, width }) => {
    const share = markShare(ratio)
    const left = align === "left" ? 0 : (1 - share.w) / 2
    const top = (1 - share.h) / 2
    const mark: TemplateNode =
      picture === ""
        ? textLayer(
            { name: `${name} name`, text: company, emphasis, align },
            { style: "label", bold: true, alignV: "center", fill: true },
          )
        : {
            type: "shape",
            name: `${name} mark`,
            props: {
              geometry: { kind: "rect" },
              plot: { x: [left, left + share.w], y: [top, top + share.h] },
              fills: [{ kind: "image", asset: picture, fit: "fit", ...(emphasis === "muted" ? muted : {}) }],
            },
          }
    return {
      type: "frame",
      name,
      props: {
        box: { x: 0, y: 0, w: width, h: size, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "plot",
          x: { kind: "linear", min: 0, max: 1 },
          y: { kind: "linear", min: 0, max: 1 },
          padding: { t: 0, r: 0, b: 0, l: 0 },
        },
      },
      children: [mark],
    }
  },
})
