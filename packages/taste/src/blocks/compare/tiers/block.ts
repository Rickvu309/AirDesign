import {
  advise,
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  filled,
  items,
  keysOf,
  text,
  counts,
  quote,
} from "../../../tree/index.js"
import { drawBlock, type Child } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { type CardRow, cardColumns, mostCards } from "../../../families/tables/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 2, most: 5 })
const amount = /\d[\d,]*(?:\.\d+)?/u

const linesOf = (words: string) =>
  words
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")

const valueOf = (price: string) => {
  const found = amount.exec(price)?.[0]
  return found === undefined ? undefined : Number(found.replaceAll(",", ""))
}

function inOrder(prices: readonly (number | undefined)[]): boolean {
  const known = prices.filter((price) => price !== undefined)
  const rising = known.every((price, at) => at === 0 || price >= known[at - 1]!)
  const falling = known.every((price, at) => at === 0 || price <= known[at - 1]!)
  return rising || falling
}

function featuresOf(kit: Kit, features: string, below: string | undefined, marker: ListMarker): readonly Child[] {
  const lines = linesOf(features)
  const keys = keysOf(lines)
  return [
    kit.part("label", {
      name: "Includes",
      text: below === undefined ? "Includes" : `Everything in ${below}, plus`,
      size: "small",
    }),
    ...(marker === "number"
      ? [kit.part("list-item", { name: "Features", text: lines.join("\n"), size: "caption", marker })]
      : lines.map((line, at) =>
          kit.part("list-item", { name: `Feature: ${keys[at]!}`, text: line, size: "caption", marker }),
        )),
  ]
}

export const tiers = defineBlock({
  name: "tiers",
  evidence: ["Levels of an offer or positions on one scale"],
  purpose: "Present the levels of one offer for a buyer to pick one.",
  guidance:
    'Two to five levels of the same offer, ordered by price, each with its name, who it is for, its price and, one per line, what it adds over the level before: the block opens each later list with "Everything in <the level before>, plus". Restate every price on the one unit and billing period in unit; a level with no list price says Custom, and a free one $0. Set pick to the recommended level\'s name, or "" for none. Options weighed on criteria go to the options table, features ticked across products to the feature matrix.',
  layout: "grid",
  minimum: { w: "{sizing.tiers.minimum.w}" },
  props: {
    unit: filled("per user a month, billed yearly", "the one unit and billing period every price is on"),
    tiers: items(
      ["name", "for", "price", "features"],
      [
        {
          name: "Starter",
          for: "Small teams trying it out",
          price: "$0",
          features: "Boards and lists\nMobile apps\nCommunity support",
        },
        {
          name: "Team",
          for: "Growing teams that work across projects",
          price: "$8",
          features: "Timeline view\nGuest access\nEmail support on working days",
        },
        {
          name: "Enterprise",
          for: "Companies with security and audit needs",
          price: "$16",
          features: "Single sign-on\nAudit log\nPhone support around the clock",
        },
      ],
      { min: 1, max: mostCards, best: "2 to 5" },
    ),
    pick: text("Team", 'the recommended level\'s name, or "" for none'),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ unit, tiers: levels, pick, marker }, kit) => {
    if (levels.length < rules.fewest || levels.length > rules.most)
      advise(
        "tiers",
        "block-count",
        levels.length < rules.fewest
          ? "1 level leaves a buyer nothing to pick from; this block reads best with two to five. Add a level, or show the one offer in a card."
          : `${String(levels.length)} levels are more than the ${String(rules.most)} a buyer compares well. Drop the levels few buyers choose, or move the full list to a feature matrix.`,
      )
    const wanted = pick.trim()
    if (wanted !== "" && !levels.some(({ name }) => name.trim() === wanted))
      throw new BlockPropertyError(
        "pick",
        `tiers: pick names no level. Give one of ${levels.map(({ name }) => quote(name)).join(", ")}, or "" for none.`,
      )
    const unpriced = levels.find(({ price }) => price.trim() === "")
    if (unpriced !== undefined)
      throw new BlockPropertyError(
        "tiers",
        `tiers: ${quote(unpriced.name)} has no price. Write its price on the shared unit, $0 for a free level, or Custom where sales quotes it.`,
      )
    if (!inOrder(levels.map(({ price }) => valueOf(price))))
      throw new BlockPropertyError(
        "tiers",
        "tiers: order the levels by price, cheapest first or dearest first, so each level adds to the one before.",
      )
    const empty = levels.find(({ features }) => linesOf(features).length === 0)
    if (empty !== undefined)
      throw new BlockPropertyError(
        "tiers",
        `tiers: ${quote(empty.name)} lists nothing it adds. Give one line for each thing it adds over the level before.`,
      )
    const keys = keysOf(
      levels.map(({ name }) => name),
      (at) => `Level ${String(at + 1)}`,
    )
    const picked = levels.findIndex(({ name }) => wanted !== "" && name.trim() === wanted)
    const rows: readonly CardRow[] = [
      ...(picked < 0
        ? []
        : [
            {
              name: "Pick",
              cells: levels.map((_, at) =>
                at === picked
                  ? [kit.part("tag", { name: "Recommended", text: "Recommended", emphasis: "emphasised" })]
                  : [],
              ),
            },
          ]),
      {
        name: "Head",
        cells: levels.map(({ name, for: audience }) => [
          kit.part("header", { name: "Name", text: name, size: "small" }),
          ...(audience.trim() === ""
            ? []
            : [kit.part("note", { name: "For", text: audience, size: "small", emphasis: "muted" })]),
        ]),
      },
      {
        name: "Price",
        cells: levels.map(({ price }) => [
          kit.part("big-number", { name: "Price", text: price.trim(), size: "medium" }),
          ...(valueOf(price) === undefined
            ? []
            : [kit.part("label", { name: "Unit", text: unit, size: "caption", emphasis: "muted" })]),
        ]),
      },
      {
        name: "Features",
        cells: levels.map(({ features }, at) =>
          featuresOf(kit, features, at === 0 ? undefined : levels[at - 1]!.name, marker),
        ),
      },
    ]
    return cardColumns(kit, {
      name: "Tiers",
      keys,
      rows,
      gutter: kit.number("{layout.region.tiers.gutterShare}"),
      joined: false,
      picked: {
        index: picked,
        draw: (name, place) =>
          drawBlock({
            type: "frame",
            name,
            props: {
              fills: [{ kind: "solid", color: { var: "background2" } }],
              strokes: [{ kind: "solid", color: { var: "accent1" } }],
              stroke: { weight: "{part.tiers.recommendation.weight}", align: "inside", dash: "solid" },
              ...place,
            },
            children: [],
          }),
      },
    })
  },
  advice: "Drop levels few buyers choose, or move the full feature list to a feature matrix.",
})
