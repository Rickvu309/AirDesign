import {
  BlockPropertyError,
  blockRules,
  type Entry,
  filled,
  keysOf,
  picture,
  records,
  text,
  counts,
} from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

export const cardGridRules = counts({ fewest: 2, oneRow: 4, most: 6, columnsInTwoRows: 3, listed: 12 })

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const inset = { t: "{inset.card}", r: "{inset.card}", b: "{inset.card}", l: "{inset.card}" } as const

type Example = { readonly picture: string; readonly title: string; readonly line: string }

const refuse = (note: string): never => {
  throw new BlockPropertyError("cards", `card-grid: ${note}`)
}

function examplesOf(cards: readonly Entry[]): readonly Example[] {
  if (cards.length < cardGridRules.fewest) refuse("give two cards or more; one example goes in picture-and-text.")
  if (cards.length > cardGridRules.most)
    refuse(
      `${String(cards.length)} cards are too many to compare. Keep the strongest six, or use picture-grid when titles alone say enough.`,
    )
  return cards.map(({ picture = "", title = "", line = "" }, at) => {
    if (line.trim() === "")
      refuse(`give card ${String(at + 1)} a line that says one thing about it; for titles alone use picture-grid.`)
    return { picture, title: title.trim(), line: line.trim() }
  })
}

function cardOf(kit: Kit, example: Example, key: string, at: number, columns: number, rows: number): Child {
  const name = `Card: ${key}`
  return kit.part(
    "card",
    { name },
    {
      cell: { row: Math.floor(at / columns), col: at % columns },
      sizing: { w: "fill", h: "fill" },
      layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
      children: [
        kit.part(
          "picture-mask",
          { name: `${name} picture`, picture: example.picture },
          {
            box: {
              x: 0,
              y: 0,
              w: 0,
              h: rows > 1 ? "{layout.region.cardPictureSmall.h}" : "{layout.region.cardPicture.h}",
              rotation: 0,
              flipH: false,
              flipV: false,
            },
            sizing: { w: "fill", h: "fixed" },
          },
        ),
        {
          type: "frame",
          name: `${name} words`,
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: "{space.100}", padding: inset, align: "top-left" },
          },
          children: [
            kit.part("header", { name: `${name} title`, text: example.title, size: "small" }),
            kit.part("label", { name: `${name} line`, text: example.line, size: "caption" }),
          ],
        },
      ],
    },
  )
}

export const cardGrid = defineBlock({
  name: "card-grid",
  need: "show",
  purpose: "Show products or examples as equal cards, each a picture, a title and one line.",
  guidance:
    "Give two to six cards in the order the title implies, each a sharp photo's https address of the example its title names, a title of a few words, and a line of one short sentence; titles in one form and lines of about one length. Every picture is cropped to the same frame; a card without a picture keeps its place with a plain fill. Two to four cards sit in one row, five or six in three columns of two rows. For pictures with titles alone use picture-grid.",
  layout: "grid",
  minimum: blockRules({ w: 1200 }),
  props: {
    title: text("Four machines carry each box from the ship to the gate", titleMeaning),
    cards: records(
      { picture: picture(), title: filled("Yard tractor"), line: text("") },
      [
        { title: "Ship-to-shore crane", line: "Lifts each box between the ship and the quay." },
        { title: "Straddle carrier", line: "Carries the box from the quay to the stack." },
        { title: "Reach stacker", line: "Stacks the box up to five high in the yard." },
        { title: "Yard tractor", line: "Pulls the box from the stack to the gate." },
      ],
      { min: 1, max: cardGridRules.listed },
    ),
  },
  variants: [],
  build: ({ title, cards }, kit) => {
    const examples = examplesOf(cards)
    const columns = examples.length <= cardGridRules.oneRow ? examples.length : cardGridRules.columnsInTwoRows
    const rows = Math.ceil(examples.length / columns)
    const keys = keysOf(examples.map((example) => example.title))
    return {
      type: "frame",
      name: "Card grid",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.body.w}",
          h: 0,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        {
          type: "frame",
          name: "Cards",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: Array.from({ length: columns }, () => ({ fr: 1 })),
              rows: Array.from({ length: rows }, () => "hug" as const),
              gap: "{gap.group}",
              padding: flat,
            },
          },
          children: examples.map((example, at) => cardOf(kit, example, keys[at]!, at, columns, rows)),
        },
      ],
    }
  },
  advice: "Use fewer cards or shorter lines, or a larger box.",
})
