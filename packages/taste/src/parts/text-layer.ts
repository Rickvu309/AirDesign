import { type Para, type Span, type Text, type TextStyleName, textFromMarkdown } from "@airdesign/doom"

import type { Emphasis } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"

export const aligns = ["left", "center", "right"] as const

type Words = {
  readonly name: string
  readonly text: string
  readonly emphasis: Emphasis
  readonly align?: (typeof aligns)[number]
}

export type TextLook = {
  readonly style: TextStyleName
  readonly color?: Span["color"]
  readonly figures?: Span["figures"]
  readonly bold?: boolean
  readonly para?: { readonly list: NonNullable<Para["list"]>; readonly spaceAfter: `{${string}}` }
  readonly alignV?: Text["alignV"]
}

const colors = { default: undefined, emphasised: { var: "accent1" }, muted: { var: "text2" } } as const

export function textLayer({ name, text, emphasis, align = "left" }: Words, look: TextLook): TemplateNode {
  const made = textFromMarkdown(text, look.style)
  const ink = colors[emphasis] ?? look.color
  const run = {
    ...(ink === undefined ? {} : { color: ink }),
    ...(look.figures === undefined ? {} : { figures: look.figures }),
    ...(look.bold === true ? { bold: true } : {}),
  }
  const runs = made.spans.length === 0 ? [{ end: made.chars.length }] : made.spans
  const spans =
    made.chars.length === 0 || Object.keys(run).length === 0 ? made.spans : runs.map((span) => ({ ...span, ...run }))
  const paras = made.paras.map((para) => ({ ...look.para, ...para, ...(align === "left" ? {} : { align }) }))
  return {
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      sizing: { w: "fill", h: "hug" },
      text: { ...made, spans, paras, ...(look.alignV === undefined ? {} : { alignV: look.alignV }) },
    },
  }
}
