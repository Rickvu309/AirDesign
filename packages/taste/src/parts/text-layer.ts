import { type Para, type Span, type Text, type TextStyleName, textFromMarkdown } from "@airdesign/doom"

import type { Emphasis } from "../block-props.js"
import { joinLastWords } from "../last-words.js"
import type { TemplateNode, TemplateProps } from "../block-tree.js"
import type { beside } from "./beside.js"

export const aligns = ["left", "center", "right"] as const

type Words = {
  readonly name: string
  readonly text: string
  readonly emphasis: Emphasis
  readonly align?: (typeof aligns)[number]
}

export type TextLook = {
  readonly style: TextStyleName
  readonly fontRole?: Text["fontRole"]
  readonly color?: Span["color"] | `{${string}}`
  readonly case?: Span["case"]
  readonly figures?: Span["figures"]
  readonly bold?: boolean
  readonly size?: `{${string}}`
  readonly para?: {
    readonly list: NonNullable<Para["list"]>
    readonly startAt?: number
    readonly spaceAfter: `{${string}}` | 0
  }
  readonly alignV?: Text["alignV"]
  readonly inset?: `{${string}}`
  readonly fill?: boolean
  readonly hug?: boolean
  readonly lastWordsTogether?: boolean
  readonly lines?: number
}

const colors = { default: undefined, emphasised: { var: "accent1" }, muted: { var: "text2" } } as const

type Beside = ReturnType<typeof beside> & { readonly hug: boolean }

export const textLayer = (words: Words, look: TextLook): TemplateNode => written(words, look)

export const textBeside = (words: Words, look: TextLook, placed: Beside): TemplateNode => written(words, look, placed)

type Written = Exclude<NonNullable<TemplateProps["text"]>, string>

export function byline({ name, text: person, emphasis }: Words, role: string): TemplateNode {
  const lines = [person.trim(), role.trim()].filter((line) => line !== "")
  const chars = lines.join("\n")
  const first = lines[0] ?? ""
  return {
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      sizing: { w: "fill", h: "hug" },
      text: {
        chars,
        spans:
          emphasis === "muted" || person.trim() === ""
            ? [{ end: chars.length, color: colors.muted }]
            : [
                { end: first.length, bold: true, color: { var: "text" } },
                ...(lines.length > 1 ? [{ end: chars.length, color: { var: "text2" } } as const] : []),
              ],
        paras: lines.map(() => ({})),
        style: "body2",
        resize: "height",
        alignV: "top",
        wrap: "words",
      },
    },
  }
}

export function textAfter(first: Written, next: Written): Written {
  if (first.chars === "") return next
  const offset = first.chars.length + 1
  const chars = `${first.chars}\n${next.chars}`
  return {
    ...first,
    chars,
    paras: [...first.paras, ...next.paras],
    spans:
      first.spans.length + next.spans.length === 0
        ? []
        : [
            ...(first.spans.length === 0 ? [{ end: first.chars.length }] : first.spans),
            { end: offset },
            ...(next.spans.length === 0
              ? [{ end: chars.length }]
              : next.spans.map((span) => ({
                  ...span,
                  end: typeof span.end === "number" ? offset + span.end : chars.length,
                }))),
          ],
  }
}

function written({ name, text, emphasis, align = "left" }: Words, look: TextLook, placed?: Beside): TemplateNode {
  const parsed = textFromMarkdown(text, look.style)
  const made =
    look.lastWordsTogether === true
      ? { ...parsed, chars: parsed.chars.split("\n").map(joinLastWords).join("\n") }
      : parsed
  const ink = colors[emphasis] ?? look.color
  const run = {
    ...(ink === undefined ? {} : { color: ink }),
    ...(look.case === undefined ? {} : { case: look.case }),
    ...(look.figures === undefined ? {} : { figures: look.figures }),
    ...(look.bold === true ? { bold: true } : {}),
    ...(look.size === undefined ? {} : { size: look.size }),
  }
  const runs = made.spans.length === 0 ? [{ end: made.chars.length }] : made.spans
  const spans =
    made.chars.length === 0 || Object.keys(run).length === 0 ? made.spans : runs.map((span) => ({ ...span, ...run }))
  const aligned = placed?.align ?? align
  const band = look.lines === undefined ? {} : { minLines: look.lines, maxLines: look.lines }
  const paras = made.paras.map((para) => ({
    ...look.para,
    ...para,
    ...band,
    ...(aligned === "left" ? {} : { align: aligned }),
    wrap: "pretty" as const,
  }))
  const hug = placed?.hug === true || look.hug === true
  return {
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      sizing: hug ? { w: "hug", h: "hug" } : { w: "fill", h: look.fill === true ? "fill" : "hug" },
      ...(placed === undefined ? {} : { plot: placed.plot }),
      text: {
        ...made,
        spans,
        paras,
        ...(look.fontRole === undefined ? {} : { fontRole: look.fontRole }),
        ...(look.alignV === undefined ? {} : { alignV: look.alignV }),
        ...(hug ? { resize: "widthAndHeight" } : {}),
        ...(placed === undefined ? {} : { wrap: "words", padding: placed.padding }),
        ...(look.inset === undefined
          ? {}
          : { padding: { t: look.inset, r: look.inset, b: look.inset, l: look.inset } }),
      },
    },
  }
}
