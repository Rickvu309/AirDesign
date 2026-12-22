import { advise, BlockPropertyError, type Item, items, keysOf, counts } from "../../../tree/index.js"
import { type Child, gridFrame, noPadding, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 2, most: 4, words: 60 })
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
  if (columns.length < rules.fewest)
    advise(
      "columns",
      "block-count",
      `one column has nothing beside it; the block reads best with ${String(rules.fewest)} to ${String(rules.most)}. Put one idea in a statement block.`,
    )
  if (columns.length > rules.most)
    advise(
      "columns",
      "block-count",
      `${String(columns.length)} columns are more than the ${String(rules.most)} that read well side by side. Put more ideas in a list, or in takeaways for one-sentence points.`,
    )
  columns.forEach(({ heading, text }, at) => {
    if (heading.trim() === "") refuse(`give column ${String(at + 1)} a heading`)
    if (text.trim() === "")
      refuse(`column ${String(at + 1)} has a heading but no text. Give it text or drop it; headings alone are a list.`)
    if (wordsIn(text) > rules.words)
      advise(
        `columns.${String(at)}.text`,
        "block-words",
        `column ${String(at + 1)} has ${String(wordsIn(text))} words, and one reads best at ${String(rules.words)} or fewer. Cut it to the point, or split the ideas across two slides.`,
      )
  })
  if (compares(columns))
    advise(
      "columns",
      "block-form",
      "the columns compare the same attributes line by line, and text columns read best with parallel ideas. Use options-table or table for an attribute grid.",
    )
  return columns
}

const acrossOf = (count: number) => (count > rules.most ? Math.ceil(count / Math.ceil(count / rules.most)) : count)

export const textColumns = defineBlock({
  name: "text-columns",
  evidence: ["Categorised findings or parallel points"],
  purpose: "Set two to four parallel ideas side by side.",
  guidance:
    "Give two or three columns, four at most, in an order that means something. Each heading names its idea or states it, in the same grammatical form as the others and never as a question; each text is a few sentences of similar length, sixty words at most. For one-sentence points use takeaways; to compare the same attributes across options use options-table.",
  layout: "grid",
  minimum: ({ columns }) => ({
    w:
      acrossOf(columns.length) <= rules.fewest
        ? "{sizing.textColumns.minimum.two.w}"
        : acrossOf(columns.length) < rules.most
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
    const across = acrossOf(columns.length)
    const bands = Math.ceil(columns.length / across)
    const cell = (at: number, line: 0 | 1) => ({
      cell: { row: Math.floor(at / across) * 2 + line, col: at % across },
      layout: {
        mode: "column" as const,
        gap: 0,
        padding: {
          ...noPadding,
          r: "{space.500}" as const,
          ...(line === 0 && at >= across ? { t: "{gap.group}" as const } : {}),
        },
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
    return gridFrame(
      "Text columns",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        columns: Array.from({ length: across }, () => ({ fr: 1 })),
        rows: Array.from({ length: bands * 2 }, () => "hug" as const),
        gap: "{gap.related}",
      },
      laid,
    )
  },
})
