import { isRefusal, props } from "@airdesign/doom"

import { BlockPropertyError, blockRules, emphasis, emphases, filled, type Property, text } from "../block-props.js"
import { definePart } from "./define-part.js"

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0

const length: Property<number> = {
  type: "a positive physical length",
  default: blockRules({ length: 5 }).length,
  accepts: positive,
}

const pixelSize: Property<number | null> = {
  type: "a positive physical length per horizontal source pixel in the same unit as length, or null when unknown",
  default: null,
  accepts: (value): value is number | null => value === null || positive(value),
}

const imageScale: Property<number> = {
  type: "a positive ratio of displayed width to source width for the same image region",
  default: 1,
  accepts: positive,
}

export const scaleBar = definePart({
  name: "scale-bar",
  group: "scale",
  tier: "simple",
  props: {
    name: text("Scale bar"),
    length,
    unit: filled("mm", "a physical unit symbol on one line"),
    pixelSize,
    imageScale,
    emphasis,
  },
  variants: emphases,
  settings: {
    ink: "{part.scale-bar.ink}",
    halo: "{part.scale-bar.halo}",
    weight: "{part.scale-bar.weight}",
    outline: "{part.scale-bar.outline}",
    gap: "{part.scale-bar.gap}",
    labelInset: "{part.scale-bar.labelInset}",
    labelSize: "{part.scale-bar.labelSize}",
  },
  build: (
    { name, length, unit, pixelSize, imageScale },
    { ink, halo, weight, outline, gap, labelInset, labelSize },
  ) => {
    if (pixelSize === null) return { type: "frame", name, children: [] }

    const width = (length / pixelSize) * imageScale
    const box = { x: 0, y: 0, w: width, h: 0, rotation: 0, flipH: false, flipV: false }
    if (!positive(width) || isRefusal(props.box.read(box)))
      throw new BlockPropertyError("length", "scale-bar: choose a length that fits at the given image calibration")

    const chars = `${String(length)} ${unit.trim()}`
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: {
          mode: "row",
          gap,
          padding: { t: 0, r: 0, b: 0, l: outline },
          align: "center-left",
        },
      },
      children: [
        {
          type: "shape",
          name: "Bar",
          props: {
            geometry: { kind: "rect" },
            sizing: { w: "fixed", h: "fixed" },
            box: { ...box, h: weight },
            fills: [{ kind: "solid", color: ink }],
            strokes: [{ kind: "solid", color: halo }],
            stroke: { weight: outline, align: "outside", dash: "solid" },
          },
        },
        {
          type: "shape",
          name: "Length",
          props: {
            geometry: { kind: "rect" },
            sizing: { w: "hug", h: "hug" },
            fills: [{ kind: "solid", color: halo }],
            text: {
              chars,
              spans: [{ end: chars.length, size: labelSize, color: ink }],
              paras: [{}],
              style: "label",
              resize: "widthAndHeight",
              alignV: "center",
              wrap: "none",
              padding: { t: 0, r: labelInset, b: 0, l: labelInset },
            },
          },
        },
      ],
    }
  },
})
