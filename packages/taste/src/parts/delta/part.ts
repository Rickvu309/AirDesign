import { choice, emphasis, emphases, magnitude, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"

export const directions = ["up", "down", "flat"] as const

const marks = {
  arrow: { up: "▲ ", down: "▼ ", flat: "▶ " },
  sign: { up: "+", down: "−", flat: "±" },
} as const

export const delta = definePart({
  name: "delta",
  group: "text",
  tier: "simple",
  props: {
    name: text("Delta"),
    value: magnitude("12%"),
    treatment: choice(["indicator", "table"], "indicator"),
    wording: text(""),
    align: choice(["left", "right"], "left"),
    direction: choice(directions, "up"),
    better: choice(["up", "down"], "up"),
    mark: choice(["arrow", "sign"], "arrow"),
    size: choice(["regular", "small"], "regular"),
    comparison: text("", "a complete signed comparison with its reference, written as one caption"),
    emphasis,
  },
  variants: emphases,
  settings: {
    comparison: { styles: { regular: "body2", small: "caption" }, color: { var: "text2" } },
    table: { style: "body2", fill: true, alignV: "top" },
    missing: "n/a",
    styles: { regular: "body", small: "label" },
    inks: { good: "{part.delta.good}", bad: "{part.delta.bad}", neutral: "{part.delta.neutral}" },
  },
  build: (
    { name, value, direction, better, mark, size, comparison, emphasis, treatment, wording, align },
    { styles, inks, table, missing, comparison: look },
  ) => {
    if (treatment === "table")
      return textLayer(
        { name, text: wording.trim() === "" ? missing : wording, emphasis: "default", align },
        { ...table, bold: emphasis === "emphasised", ...(align === "right" ? { figures: "tabular" } : {}) },
      )
    if (comparison !== "")
      return textLayer({ name, text: comparison, emphasis }, { style: look.styles[size], color: look.color })
    const chars = `${marks[mark][direction]}${value}`
    const meaning = direction === "flat" || emphasis === "muted" ? "neutral" : direction === better ? "good" : "bad"
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        sizing: { w: "hug", h: "hug" },
        text: {
          chars,
          spans: [
            {
              end: chars.length,
              color: inks[meaning],
              figures: "tabular",
              ...(emphasis === "emphasised" ? { bold: true } : {}),
            },
          ],
          paras: [{}],
          style: styles[size],
          resize: "widthAndHeight",
          alignV: "top",
        },
      },
    }
  },
})
