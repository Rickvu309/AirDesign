import { type ColorVar, textFromMarkdown } from "@airdesign/doom"
import type { TemplateNode } from "../block-tree.js"
import { type Emphasis } from "../block-props.js"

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
