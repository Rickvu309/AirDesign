import {
  aspect,
  BlockPropertyError,
  filled,
  fraction,
  keysOf,
  list,
  picture,
  type Property,
  text,
  counts,
} from "../block-props.js"
import { defineBlock } from "./define-block.js"
import { pictureBox } from "./picture-box.js"

const minimum = {
  regular: { w: "{sizing.documentExcerpt.minimum.regular.w}", h: "{sizing.documentExcerpt.minimum.regular.h}" },
  compact: { w: "{sizing.documentExcerpt.minimum.compact.w}", h: "{sizing.documentExcerpt.minimum.compact.h}" },
} as const

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const unit = { kind: "linear", min: 0, max: 1 } as const
const rules = counts({ fewest: 1, most: 2 })
type Passage = {
  readonly text: string
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

const words = filled("")
const edge = fraction(0)
const passage: Property<Passage> = {
  default: { text: "Source passage", left: 0, top: 0, right: 1, bottom: 1 },
  type: "{ text, left, top, right, bottom }, the exact words and the coordinates of the box from 0 to 1 across and down the source image",
  accepts: (value): value is Passage => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    if (!("text" in value && "left" in value && "top" in value && "right" in value && "bottom" in value)) return false
    const { text, left, top, right, bottom, ...rest } = value
    return (
      Object.keys(rest).length === 0 &&
      words.accepts(text) &&
      edge.accepts(left) &&
      edge.accepts(top) &&
      edge.accepts(right) &&
      edge.accepts(bottom) &&
      left < right &&
      top < bottom
    )
  },
}

export const documentExcerpt = defineBlock({
  name: "document-excerpt",
  need: "show",
  purpose: "Box up to two passages in a source page and show their exact words at reading size.",
  guidance:
    "Give the picture of one page and identify the source, section or page in locator. Give the picture’s width divided by its height as aspect. For each passage, give the exact words and its box as left, top, right and bottom fractions of the image, measured from the top left. Keep both passages in page order. Set title to a fair characterization or leave it empty. With no picture, use the sourced text quotations alone. For more passages, use separate document-excerpt blocks or a table to compare clauses.",
  layout: "grid",
  forms: ["regular", "compact"],
  minimum,
  props: {
    picture: picture(),
    aspect: aspect(1020 / 1722),
    title: text("Article I establishes Congress and sets eligibility"),
    locator: filled("U.S. Constitution · Senate Manual p. 569"),
    passages: list(
      passage,
      [
        {
          text: "All legislative Powers herein granted shall be vested in a Congress of the United States, which shall consist of a Senate and House of Representatives.",
          left: 0.06,
          top: 0.373,
          right: 0.898,
          bottom: 0.443,
        },
        {
          text: "have attained to the Age of twenty five Years",
          left: 0.06,
          top: 0.568,
          right: 0.731,
          bottom: 0.592,
        },
      ],
      rules.most,
      `one or two passages, each ${passage.type}. Use separate document-excerpt blocks or a table for more`,
    ),
  },
  variants: [],
  build: ({ picture, aspect, title, locator, passages }, kit, form) => {
    if (passages.length < rules.fewest) throw new BlockPropertyError("passages", "Give one or two passages to quote.")
    const withPage = picture !== ""
    const keys = keysOf(passages.map(({ text }) => text))
    const excerpts = passages.map((passage, at) => ({ ...passage, name: `Passage: ${keys[at]!}` }))
    return {
      type: "frame",
      name: "Document excerpt",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.documentExcerpt.w}",
          h: "{layout.region.documentExcerpt.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "grid",
          columns: withPage ? ["hug", { fr: 1 }] : [{ fr: 1 }],
          rows: [{ fr: 1 }],
          gap: "{gap.section}",
          padding: flat,
        },
      },
      children: [
        ...(withPage
          ? [
              {
                type: "frame" as const,
                name: "Page detail",
                props: {
                  cell: { row: 0, col: 0 },
                  box: pictureBox(aspect, {
                    w: kit.number("{layout.region.documentExcerpt.photo.w}"),
                    h: kit.number(minimum[form].h),
                  }),
                  sizing: { w: "fixed", h: "fixed" } as const,
                  layout: { mode: "plot", x: unit, y: unit, padding: flat } as const,
                },
                children: [
                  kit.part("picture-mask", { name: "Source page", picture }),
                  ...excerpts.map(({ name, left, top, right, bottom }) =>
                    kit.part(
                      "highlight",
                      { name: `${name} outline`, look: "ring", round: "none" },
                      { plot: { x: [left, right], y: [1 - bottom, 1 - top] } },
                    ),
                  ),
                ],
              },
            ]
          : []),
        {
          type: "frame",
          name: "Reading view",
          props: {
            cell: { row: 0, col: withPage ? 1 : 0 },
            sizing: { w: "fill", h: "fill" },
            layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "center-left" },
          },
          children: [
            ...(title === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
            kit.part("caption", { name: "Source locator", text: locator }),
            ...excerpts.map(({ name, text: words }) =>
              kit.part(
                "card",
                { name: `${name} enlargement` },
                {
                  sizing: { w: "fill", h: "hug" },
                  layout: {
                    mode: "column",
                    gap: 0,
                    padding: { t: "{inset.text}", r: "{inset.text}", b: "{inset.text}", l: "{inset.text}" },
                    align: "top-left",
                  },
                  children: [kit.part("note", { name: `${name} words`, text: `“${words}”` })],
                },
              ),
            ),
          ],
        },
        ...(withPage
          ? excerpts.map(({ name }) =>
              kit.part("callout", {
                name: `${name} leader`,
                treatment: "anchored",
                from: `${name} outline`,
                to: `${name} enlargement`,
                fromSite: "r",
                toSite: "l",
                emphasis: "emphasised",
              }),
            )
          : []),
      ],
    }
  },
})
