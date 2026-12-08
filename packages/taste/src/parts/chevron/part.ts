import { choice, emphasis, emphases, text } from "../../block-props.js"
import { fixedFacts } from "../../fixed-facts.js"
import { definePart } from "../define-part.js"
import { tones } from "../node-words.js"
import { textLayer } from "../text-layer.js"
import { originBox } from "../../block-tree.js"

export const tails = ["notched", "flat"] as const
export const chevronHeights = ["regular", "short"] as const

export const chevron = definePart({
  name: "chevron",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Chevron"),
    text: text(""),
    emphasis,
    tone: choice(tones, "quiet"),
    tail: choice(tails, "notched"),
    height: choice(chevronHeights, "regular"),
  },
  variants: emphases,
  settings: {
    heights: { regular: "{part.chevron.height}", short: "{part.chevron.height.short}" },
    inset: "{part.chevron.inset}",
    behind: "{part.chevron.behind}",
    fills: { quiet: "background2", light: "accent1" },
    inks: { default: "text", emphasised: "text", muted: "text2" },
    onFill: "background",
  },
  build: (
    { name, text, emphasis, tone, tail, height },
    { heights, inset, behind, fills, inks, onFill },
    _content,
    kit,
  ) => {
    const solid = tone === "light" && emphasis === "emphasised"
    const pointDepth = kit.number(heights.short) / fixedFacts.thirdsInWhole
    const adjustment = (pointDepth / kit.number(heights[height])) * fixedFacts.presetAdjustPerWhole
    const layer = textLayer(
      { name, text, emphasis: "default", align: "center" },
      { style: "body2", bold: true, alignV: "center", color: { var: solid ? onFill : inks[emphasis] } },
    )
    const written = layer.props?.text
    if (typeof written !== "object") throw new Error("chevron: its name draws as text")
    return {
      ...layer,
      props: {
        ...layer.props,
        geometry: {
          kind: "preset",
          name: tail === "flat" ? "homePlate" : "chevron",
          adjust: [adjustment],
        },
        box: originBox(0, heights[height]),
        sizing: { w: "fill", h: "fixed" },
        fills: [
          {
            kind: "solid",
            color: { var: fills[tone] },
            ...(tone === "light" && !solid ? { opacity: behind } : {}),
          },
        ],
        text: { ...written, resize: "fixed", padding: { t: inset, r: inset, b: inset, l: inset } },
      },
    }
  },
})
