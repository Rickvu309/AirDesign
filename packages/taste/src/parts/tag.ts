import { textFromMarkdown } from "@airdesign/doom"

import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { aligns, textLayer } from "./text-layer.js"

export const tag = definePart({
  name: "tag",
  group: "annotation",
  tier: "simple",
  props: {
    name: text("Tag"),
    text: text("Tag"),
    emphasis,
    appearance: choice(["pill", "inline"], "pill"),
    align: choice(aligns, "left"),
  },
  variants: emphases,
  settings: {
    fills: { default: "background2", emphasised: "accent1", muted: "background2" },
    inks: { default: "text", emphasised: "background", muted: "text2" },
    across: "{part.tag.inset.x}",
    down: "{part.tag.inset.y}",
    radius: "{part.tag.radius}",
    inline: { style: "caption" },
  },
  build: ({ name, text: words, emphasis, appearance, align }, { fills, inks, across, down, radius, inline }) => {
    if (appearance === "inline") return textLayer({ name, text: words, emphasis, align }, inline)
    const written = textFromMarkdown(words, "label")
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        sizing: { w: "hug", h: "hug" },
        radius,
        fills: [{ kind: "solid", color: { var: fills[emphasis] } }],
        text: {
          ...written,
          spans: [{ end: written.chars.length, color: { var: inks[emphasis] } }],
          resize: "widthAndHeight",
          padding: { t: down, r: across, b: down, l: across },
        },
      },
    }
  },
})
