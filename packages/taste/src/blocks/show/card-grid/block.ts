import {
  advise,
  BlockPropertyError,
  type Entry,
  filled,
  keysOf,
  picture,
  records,
  text,
  counts,
} from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, noPadding, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

export const cardGridRules = counts({ fewest: 2, oneRow: 4, most: 6, columnsInTwoRows: 3, listed: 12 })
const inset = { t: "{inset.card}", r: "{inset.card}", b: "{inset.card}", l: "{inset.card}" } as const

type Example = { readonly picture: string; readonly title: string; readonly line: string }

const refuse = (note: string): never => {
  throw new BlockPropertyError("cards", `card-grid: ${note}`)
}

function examplesOf(cards: readonly Entry[]): readonly Example[] {
  if (cards.length < cardGridRules.fewest)
    advise(
      "cards",
      "block-count",
      "one card has nothing beside it to compare. Give two or more, or use picture-and-text for one example.",
    )
  if (cards.length > cardGridRules.most)
    advise(
      "cards",
      "block-count",
      `${String(cards.length)} cards are more than the ${String(cardGridRules.most)} a reader compares well. Keep the strongest, or use picture-grid when titles alone say enough.`,
    )
  return cards.map(({ picture = "", title = "", line = "" }, at) => {
    if (line.trim() === "")
      advise(
        `cards.${String(at)}.line`,
        "block-form",
        `card ${String(at + 1)} has no line. Say one thing about it, or use picture-grid for titles alone.`,
      )
    if (title.trim() === "") refuse(`give card ${String(at + 1)} a title.`)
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
      layout: { mode: "column", gap: 0, padding: noPadding, align: "top-left" },
      children: [
        kit.part(
          "picture-mask",
          { name: `${name} picture`, picture: example.picture },
          {
            box: originBox(0, rows > 1 ? "{layout.region.cardPictureSmall.h}" : "{layout.region.cardPicture.h}"),
            sizing: { w: "fill", h: "fixed" },
          },
        ),
        columnFrame(`${name} words`, { sizing: { w: "fill", h: "hug" }, gap: "{space.100}", padding: inset }, [
          kit.part("header", { name: `${name} title`, text: example.title, size: "small" }),
          ...(example.line === ""
            ? []
            : [kit.part("caption", { name: `${name} line`, text: example.line, size: "compact", ink: "inherit" })]),
        ]),
      ],
    },
  )
}

export const cardGrid = defineBlock({
  name: "card-grid",
  evidence: ["Products or features with names and short descriptions"],
  purpose: "Show products or examples as equal cards, each a picture, a title and one line.",
  guidance:
    "Give two to six cards in the order the title implies, each a sharp photo's https address of the example its title names, a title of a few words, and a line of one short sentence; titles in one form and lines of about one length. Every picture is cropped to the same frame; a card without a picture keeps its place with a plain fill. Two to four cards sit in one row, five or six in three columns of two rows. For pictures with titles alone use picture-grid.",
  layout: "grid",
  minimum: { w: "{sizing.cardGrid.minimum.w}" },
  props: {
    title: text("Four defences hold the coast against the sea", titleMeaning),
    cards: records(
      { picture: picture(), title: filled("Timber groynes"), line: text("") },
      [
        { title: "Concrete armour", line: "Breaks each wave before it reaches the shore." },
        { title: "Salt marsh", line: "Slows the water and traps the silt." },
        { title: "Dunes", line: "Hold back the surge on open beaches." },
        { title: "Timber groynes", line: "Stop the current carrying sand away." },
      ],
      { min: 1, max: cardGridRules.listed },
    ),
  },
  variants: [],
  build: ({ title, cards }, kit) => {
    const examples = examplesOf(cards)
    const columns =
      examples.length <= cardGridRules.oneRow
        ? examples.length
        : Math.max(cardGridRules.columnsInTwoRows, Math.ceil(examples.length / 2))
    const rows = Math.ceil(examples.length / columns)
    const keys = keysOf(examples.map((example) => example.title))
    return columnFrame(
      "Card grid",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        gridFrame(
          "Cards",
          {
            sizing: { w: "fill", h: "hug" },
            columns: Array.from({ length: columns }, () => ({ fr: 1 })),
            rows: Array.from({ length: rows }, () => "hug" as const),
            gap: "{gap.group}",
          },
          examples.map((example, at) => cardOf(kit, example, keys[at]!, at, columns, rows)),
        ),
      ],
    )
  },
  advice: "Use fewer cards or shorter lines, or a larger box.",
})
