import { type ColorVar, textFromMarkdown } from "@airdesign/doom"

import type { TemplateNode } from "../../block-tree.js"
import { BlockPropertyError, type Emphasis, choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { aligns, textLayer } from "../text-layer.js"

type TagLook = {
  readonly fills: Readonly<Record<Emphasis, ColorVar>>
  readonly inks: Readonly<Record<Emphasis, ColorVar>>
  readonly across: `{${string}}`
  readonly down: `{${string}}`
  readonly radius: `{${string}}`
}

export function tagBadge(
  { name, words, emphasis }: { name: string; words: string; emphasis: Emphasis },
  { fills, inks, across, down, radius }: TagLook,
): TemplateNode {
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
}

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
