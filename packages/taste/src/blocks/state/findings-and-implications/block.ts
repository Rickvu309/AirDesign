import {
  itemOrder,
  type ListMarker,
  advise,
  BlockPropertyError,
  filled,
  type Item,
  items,
  keysOf,
  counts,
} from "../../../tree/index.js"
import { type Child, columnFrame, noPadding, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, ruledRows, shared } from "../../../families/tables/index.js"

const rules = counts({ fewest: 2, most: 6, findingWords: 25, implicationWords: 30, points: 3 })
const inside = { t: "{inset.text}", r: "{inset.text}", b: "{inset.text}", l: "{inset.text}" } as const
const tracks = gridOf(shared([1, "{layout.region.findingsAndImplications.gutterShare}", 1]), 0, (kind) =>
  kind === "head" ? { ...noPadding, b: "{space.150}" } : noPadding,
)

type Pair = Item<"finding" | "implication">

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length
const linesOf = (said: string) =>
  said
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")

const refuse = (note: string): never => {
  throw new BlockPropertyError("pairs", `findings-and-implications: ${note}`)
}

function checked(pairs: readonly Pair[]): readonly Pair[] {
  if (pairs.length < rules.fewest)
    advise(
      "pairs",
      "block-count",
      `one finding makes a thin block; it reads best with ${String(rules.fewest)} to ${String(rules.most)}. Put one finding and its consequence in a statement or a problem-and-solution block.`,
    )
  if (pairs.length > rules.most)
    advise(
      "pairs",
      "block-count",
      `${String(pairs.length)} findings are more than the ${String(rules.most)} a slide reads well with. Group them under themes, or split them across slides.`,
    )
  pairs.forEach(({ finding, implication }, at) => {
    const n = String(at + 1)
    if (finding.trim() === "") refuse(`give pair ${n} a finding`)
    if (implication.trim() === "")
      refuse(`finding ${n} has no implication. A finding without its consequence belongs in takeaways or an appendix.`)
    if (wordsIn(finding) > rules.findingWords)
      advise(
        `pairs.${String(at)}.finding`,
        "block-words",
        `finding ${n} has ${String(wordsIn(finding))} words, and one reads best at ${String(rules.findingWords)} or fewer. Cut it to the fact and its number.`,
      )
    if (linesOf(implication).length > rules.points)
      advise(
        `pairs.${String(at)}.implication`,
        "block-count",
        `finding ${n} has ${String(linesOf(implication).length)} implications, more than the ${String(rules.points)} that read well beside it. Keep the ones that matter most.`,
      )
    if (wordsIn(implication) > rules.implicationWords)
      advise(
        `pairs.${String(at)}.implication`,
        "block-words",
        `implication ${n} has ${String(wordsIn(implication))} words, and one reads best at ${String(rules.implicationWords)} or fewer. Say what to do or what follows, briefly.`,
      )
  })
  return pairs
}

function meaningOf(kit: Kit, key: string, implication: string, marker: ListMarker): Child {
  const lines = linesOf(implication)
  return lines.length === 1
    ? kit.part("note", { name: `Implication: ${key}`, text: lines[0]! })
    : kit.part("list-item", { name: `Implication: ${key}`, text: lines.join("\n"), size: "small", marker })
}

export const findingsAndImplications = defineBlock({
  name: "findings-and-implications",
  evidence: ["Findings and what they mean"],
  purpose: "Turn findings into what they mean for the audience.",
  guidance:
    "Give two to six findings, each a specific fact with its number, level with what it means for the audience or what to do about it. Write the implications in one grammatical form, all actions or all consequences, and never restate the finding. Up to three short implications, one a line, may follow from one finding. Name the two columns in found and means.",
  layout: "sequence",
  minimum: { w: "{sizing.findingsAndImplications.minimum.w}" },
  props: {
    found: filled("What we found", "the findings column's heading"),
    means: filled("What it means for us", "the implications column's heading"),
    pairs: items(
      ["finding", "implication"],
      [
        {
          finding: "Two in three support calls ask where an order is, not how a product works.",
          implication: "Send live tracking by text, which should remove about 40% of calls before they reach an agent.",
        },
        {
          finding: "Customers who wait over 4 minutes on hold are three times as likely to cancel.",
          implication: "Staff the Monday morning peak first, when 70% of the long waits happen.",
        },
        {
          finding: "Chat closes 82% of questions in one contact, against 61% by phone.",
          implication: "Move routine questions to chat and keep the phone lines for complaints and large orders.",
        },
      ],
      { min: 1, max: 12 },
    ),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ found, means, pairs, marker }, kit) => {
    const keys = keysOf(
      checked(pairs).map(({ finding }) => finding),
      (at) => `Pair ${String(at + 1)}`,
      ["Header", "Pairs"],
    )
    const heading = (name: string, words: string, col: number): Child =>
      columnFrame(
        name,
        { cell: { row: 0, col }, sizing: { w: "fill", h: "hug" }, padding: { ...noPadding, l: "{inset.text}" } },
        [kit.part("label", { name: `${name} heading`, text: words.trim(), size: "small" })],
      )
    const cells = pairs.map(({ finding, implication }, at): readonly Child[] => {
      const key = keys[at]!
      return [
        columnFrame(`Found: ${key}`, { cell: { row: 0, col: 0 }, sizing: { w: "fill", h: "fill" }, padding: inside }, [
          kit.part("note", { name: `Finding: ${key}`, text: finding.trim() }),
        ]),
        kit.part(
          "card",
          { name: `Means: ${key}` },
          {
            cell: { row: 0, col: 2 },
            sizing: { w: "fill", h: "fill" },
            layout: { mode: "column", gap: 0, padding: inside, align: "top-left" },
            children: [meaningOf(kit, key, implication, marker)],
          },
        ),
      ]
    })
    const [header, ...rows] = ruledRows(kit, {
      header: [heading("Found", found, 0), heading("Means", means, 2)],
      body: cells,
      rowNames: keys.map((key) => `Pair: ${key}`),
      total: false,
      grid: tracks,
      separator: "space",
      arrow: (at) => {
        const key = keys[at]!
        return { name: `Leads to: ${key}`, from: `Found: ${key}`, to: `Means: ${key}` }
      },
    })
    return columnFrame(
      "Findings and implications",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [header, columnFrame("Pairs", { sizing: { w: "fill", h: "hug" }, gap: "{space.150}" }, rows)],
    )
  },
})
