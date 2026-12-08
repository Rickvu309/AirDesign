import { BlockPropertyError, choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { aligns, textLayer } from "../text-layer.js"
import { tagBadge } from "../tag-badge.js"

export const tag = definePart({
  name: "tag",
  group: "annotation",
  tier: "simple",
  props: {
    name: text("Tag"),
    text: text("Tag"),
    emphasis,
    appearance: choice(["pill", "inline", "label", "caption"], "pill"),
    align: choice(aligns, "left"),
  },
  variants: emphases,
  settings: {
    label: { style: "label" },
    caption: { style: "body2", color: { var: "text2" } },
    fills: { default: "background2", emphasised: "accent1", muted: "background2" },
    inks: { default: "text", emphasised: "background", muted: "text2" },
    across: "{part.tag.inset.x}",
    down: "{part.tag.inset.y}",
    radius: "{part.tag.radius}",
    inline: { style: "caption" },
  },
  build: ({ name, text: words, emphasis, appearance, align }, { fills, inks, across, down, radius, ...looks }) => {
    if (words.includes("\n"))
      throw new BlockPropertyError("text", "tag: keep a tag to one line; put longer words in a label beside it.")
    if (appearance !== "pill") return textLayer({ name, text: words, emphasis, align }, looks[appearance])
    if (words.trim() === "") return textLayer({ name, text: "", emphasis, align }, { style: "label", hug: true })
    return tagBadge({ name, words, emphasis }, { fills, inks, across, down, radius })
  },
})
