import { BlockPropertyError, type Item, items, keysOf, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 2, most: 4, words: 60 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const

type Column = Item<"heading" | "text">

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length

const refuse = (note: string): never => {
  throw new BlockPropertyError("columns", `text-columns: ${note}`)
}

const attributesOf = (said: string) =>
  said
    .split("\n")
    .map((line) => /^([^:]{1,40}):\s/u.exec(line.trim())?.[1]?.trim().toLowerCase() ?? "")
    .filter((attribute) => attribute !== "")

function compares(columns: readonly Column[]): boolean {
  const sets = columns.map(({ text }) => attributesOf(text))
  if (sets.some((attributes) => attributes.length < 2)) return false
  const first = [...sets[0]!].toSorted().join("\n")
  return sets.every((attributes) => [...attributes].toSorted().join("\n") === first)
}

function checked(columns: readonly Column[]): readonly Column[] {
  if (columns.length < rules.fewest || columns.length > rules.most)
    refuse(
      `give two to four columns, not ${String(columns.length)}. ${columns.length < rules.fewest ? "One idea is a statement block." : "Five or more ideas belong in a list, or in takeaways for one-sentence points."}`,
    )
  columns.forEach(({ heading, text }, at) => {
    if (heading.trim() === "") refuse(`give column ${String(at + 1)} a heading`)
    if (text.trim() === "")
      refuse(`column ${String(at + 1)} has a heading but no text. Give it text or drop it; headings alone are a list.`)
    if (wordsIn(text) > rules.words)
      refuse(
        `column ${String(at + 1)} runs past ${String(rules.words)} words. Cut it to the point, or split the ideas across two slides.`,
      )
  })
  if (compares(columns))
    refuse(
      "the columns compare the same attributes line by line. Use options-table or table for an attribute grid; text columns hold parallel ideas.",
    )
  return columns
}

export const textColumns = defineBlock({
  name: "text-columns",
  need: "state",
  purpose: "Set two to four parallel ideas side by side.",
  guidance:
    "Give two or three columns, four at most, in an order that means something. Each heading names its idea or states it, in the same grammatical form as the others and never as a question; each text is a few sentences of similar length, sixty words at most. For one-sentence points use takeaways; to compare the same attributes across options use options-table.",
  layout: "grid",
  minimum: ({ columns }) => ({
    w:
      columns.length <= rules.fewest
        ? "{sizing.textColumns.minimum.two.w}"
        : columns.length < rules.most
          ? "{sizing.textColumns.minimum.three.w}"
          : "{sizing.textColumns.minimum.four.w}",
  }),
  props: {
    columns: items(
      ["heading", "text"],
      [
        {
          heading: "Online orders lead our growth",
          text: "Online sales grew **38%** last year and now make up 27% of revenue. Two in three orders come from a phone, and shoppers under 40 place most of them.",
        },
        {
          heading: "Delivery gets cheaper with volume",
          text: "Every extra 1,000 orders a week cuts the cost of a drop by about **4%**. At today's growth, delivery covers its own costs within 18 months without raising the fee.",
        },
        {
          heading: "Stores still close the sale",
          text: "Half of online buyers visit a store first to see or try the product. Customers within 30 minutes of a store place **18% more online orders** than those further away.",
        },
      ],
      { min: 1, max: 12 },
    ),
  },
  variants: [],
  build: ({ columns }, kit) => {
    const keys = keysOf(checked(columns).map(({ heading }) => heading))
    const cell = (col: number, row: number) => ({
      cell: { row, col },
      layout: {
        mode: "column" as const,
        gap: 0,
        padding: { ...flat, r: "{space.500}" as const },
        align: "top-left" as const,
      },
    })
    const laid = columns.flatMap(({ heading, text }, at): Child[] => [
      {
        type: "frame",
        name: `Heading cell: ${keys[at]!}`,
        props: { sizing: { w: "fill", h: "hug" }, ...cell(at, 0) },
        children: [
          kit.part("header", {
            name: `Heading: ${keys[at]!}`,
            text: heading.trim(),
            size: "smaller",
            lastWords: "together",
          }),
        ],
      },
      {
        type: "frame",
        name: `Text cell: ${keys[at]!}`,
        props: { sizing: { w: "fill", h: "hug" }, ...cell(at, 1) },
        children: [kit.part("note", { name: `Text: ${keys[at]!}`, text: text.trim() })],
      },
    ])
    return {
      type: "frame",
      name: "Text columns",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns: columns.map(() => ({ fr: 1 })),
          rows: ["hug", "hug"],
          gap: "{gap.related}",
          padding: flat,
        },
      },
      children: laid,
    }
  },
})
