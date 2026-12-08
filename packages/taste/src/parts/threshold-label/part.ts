import { choice, emphasis, emphases, text } from "../../block-props.js"
import { beside, sides } from "../beside.js"
import { definePart } from "../define-part.js"
import { aligns, textBeside, textLayer } from "../text-layer.js"

export const thresholdLabel = definePart({
  name: "threshold-label",
  group: "annotation",
  tier: "simple",
  props: {
    name: text("Threshold label"),
    text: text(""),
    emphasis,
    side: choice(["none", ...sides], "above"),
    treatment: choice(["note", "key", "direct"], "note"),
    align: choice(aligns, "left"),
    tone: choice(["muted", "plain"], "muted"),
  },
  variants: emphases,
  settings: { style: "caption", gap: "{part.threshold-label.gap}", wrapGap: "{part.threshold-label.wrapGap}" },
  build: ({ name, text, emphasis, side, tone, treatment, align }, { style, gap, wrapGap }) => {
    if (treatment === "key") return textLayer({ name, text, emphasis, align }, { style, hug: true })
    if (treatment === "direct")
      return side === "none"
        ? textLayer({ name, text, emphasis, align }, { style, hug: true })
        : textBeside({ name, text, emphasis }, { style }, { ...beside(side, wrapGap), hug: true })
    const words = { name, text, emphasis: emphasis === "default" && tone === "muted" ? "muted" : emphasis } as const
    return side === "none"
      ? textLayer(words, { style })
      : textBeside(words, { style }, { ...beside(side, tone === "plain" ? wrapGap : gap), hug: tone !== "plain" })
  },
})
