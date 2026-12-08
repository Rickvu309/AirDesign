import { textFromMarkdown } from "@airdesign/doom"

import { emphasis, emphases, filled, text } from "../../block-props.js"
import { definePart } from "../define-part.js"

export const gitTag = definePart({
  name: "git-tag",
  group: "annotation",
  tier: "simple",
  props: { name: text("Release tag"), text: filled("v1.0.0"), emphasis },
  variants: emphases,
  settings: {
    weight: "{part.git-tag.weight}",
    point: "{part.git-tag.point}",
    across: "{part.git-tag.inset.x}",
    down: "{part.git-tag.inset.y}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    inks: { default: "text", emphasised: "text", muted: "text2" },
  },
  build: ({ name, text: words, emphasis }, { weight, point, across, down, colors, inks }) => {
    const written = textFromMarkdown(words, "label")
    return {
      type: "shape",
      name,
      props: {
        sizing: { w: "fixed", h: "fixed" },
        geometry: { kind: "preset", name: "homePlate" },
        fills: [{ kind: "solid", color: { var: "background" } }],
        strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
        stroke: { weight, align: "inside", dash: "solid" },
        text: {
          ...written,
          spans: [{ end: written.chars.length, color: { var: inks[emphasis] } }],
          resize: "fixed",
          alignV: "center",
          wrap: "none",
          padding: { t: down, r: point, b: down, l: across },
        },
      },
    }
  },
})
