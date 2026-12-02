import {
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  filled,
  type Item,
  items,
  keysOf,
  counts,
} from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 2, most: 6, findingWords: 25, implicationWords: 30, points: 3 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const inside = { t: "{inset.text}", r: "{inset.text}", b: "{inset.text}", l: "{inset.text}" } as const
const tracks = {
  mode: "grid",
  columns: [{ fr: 1 }, { fr: "{layout.region.findingsAndImplications.gutterShare}" }, { fr: 1 }],
  rows: ["hug"],
  gap: 0,
  padding: flat,
} as const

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
  if (pairs.length < rules.fewest || pairs.length > rules.most)
    refuse(
      `give two to six findings, not ${String(pairs.length)}. ${pairs.length < rules.fewest ? "One finding and its consequence is a statement or a problem-and-solution block." : "Group the findings under themes, or split them across slides."}`,
    )
  pairs.forEach(({ finding, implication }, at) => {
    const n = String(at + 1)
    if (finding.trim() === "") refuse(`give pair ${n} a finding`)
    if (implication.trim() === "")
      refuse(`finding ${n} has no implication. A finding without its consequence belongs in takeaways or an appendix.`)
    if (wordsIn(finding) > rules.findingWords)
      refuse(`finding ${n} runs past ${String(rules.findingWords)} words. Cut it to the fact and its number.`)
    if (linesOf(implication).length > rules.points)
      refuse(`finding ${n} has more than three implications. Keep the three that matter most.`)
    if (wordsIn(implication) > rules.implicationWords)
      refuse(
        `implication ${n} runs past ${String(rules.implicationWords)} words. Say what to do or what follows, briefly.`,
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
  need: "state",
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
    const heading = (name: string, words: string, col: number): Child => ({
      type: "frame",
      name,
      props: {
        cell: { row: 0, col },
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: 0, padding: { ...flat, l: "{inset.text}" }, align: "top-left" },
      },
      children: [kit.part("label", { name: `${name} heading`, text: words.trim(), size: "small" })],
    })
    const rows = pairs.map(({ finding, implication }, at): Child => {
      const key = keys[at]!
      return kit.part(
        "row",
        { name: `Pair: ${key}`, rule: "none" },
        {
          sizing: { w: "fill", h: "hug" },
          layout: tracks,
          children: [
            {
              type: "frame",
              name: `Found: ${key}`,
              props: {
                cell: { row: 0, col: 0 },
                sizing: { w: "fill", h: "fill" },
                layout: { mode: "column", gap: 0, padding: inside, align: "top-left" },
              },
              children: [kit.part("note", { name: `Finding: ${key}`, text: finding.trim() })],
            },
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
            kit.part("arrow", { name: `Leads to: ${key}`, from: `Found: ${key}`, to: `Means: ${key}`, ends: "clear" }),
          ],
        },
      )
    })
    return {
      type: "frame",
      name: "Findings and implications",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        kit.part(
          "header-row",
          { name: "Header" },
          {
            sizing: { w: "fill", h: "hug" },
            layout: { ...tracks, padding: { ...flat, b: "{space.150}" } },
            children: [heading("Found", found, 0), heading("Means", means, 2)],
          },
        ),
        {
          type: "frame",
          name: "Pairs",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: "{space.150}", padding: flat, align: "top-left" },
          },
          children: rows,
        },
      ],
    }
  },
})
