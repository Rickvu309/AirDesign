import { BlockPropertyError, choice, items, keysOf, counts as itemCounts } from "../block-props.js"
import { defineBlock } from "./define-block.js"

const counts = itemCounts({ fewest: 3, withSupport: 5, most: 9, leadWords: 20 })

const wordsIn = (words: string) => words.split(/\s+/).filter((word) => word !== "").length

export const takeaways = defineBlock({
  name: "takeaways",
  need: "state",
  purpose: "Sum up a section.",
  guidance:
    "Three to five points, most important first, each a conclusion its reader should keep in twenty words or fewer. A point's support holds the fact behind it; leave it empty to drop it. Six to nine points take leads only. Number the points only when the deck numbers its sections the same way.",
  layout: "sequence",
  minimum: { w: "{sizing.takeaways.minimum.w}" },
  props: {
    points: items(
      ["lead", "support"],
      [
        {
          lead: "Demand in Benelux can carry 40 stores",
          support: "Footfall in the 12 target cities matches our best Nordic sites",
        },
        {
          lead: "Net store costs land within 2 points of the Nordic average",
          support: "Rents run 18% higher, but staff cost 9% less",
        },
        {
          lead: "The market leaders leave online sales to us",
          support: "The two chains that hold 61% of the market sell only in store",
        },
        {
          lead: "The stores pay back in 26 months, inside the 36-month limit",
          support: "A $14M outlay returns $6.5M of store profit a year",
        },
      ],
      { min: 1, max: 20 },
    ),
    marker: choice(["plain", "number"], "plain"),
  },
  variants: ["numbered"],
  build: ({ points, marker }, kit) => {
    if (points.length < counts.fewest || points.length > counts.most)
      throw new BlockPropertyError(
        "points",
        `takeaways: give three to nine points, not ${String(points.length)}. ${points.length < counts.fewest ? "Fewer points belong in a statement block." : "Split them across two slides."}`,
      )
    const long = points.findIndex(({ lead }) => wordsIn(lead) > counts.leadWords)
    if (long !== -1)
      throw new BlockPropertyError(
        "points",
        `takeaways: point ${String(long + 1)}'s lead runs past twenty words. Cut it to the conclusion and move the rest to its support.`,
      )
    if (points.length > counts.withSupport && points.some(({ support }) => support.trim() !== ""))
      throw new BlockPropertyError(
        "points",
        "takeaways: six or more points take leads only. Empty every support, or keep five points.",
      )
    const keys = keysOf(points.map(({ lead }) => lead))
    return {
      type: "frame",
      name: "Takeaways",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: points.map(({ lead, support }, at) =>
        kit.part(
          "rule",
          { name: `Takeaway: ${keys[at]!}` },
          {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: 0, padding: { t: "{space.300}", r: 0, b: 0, l: 0 }, align: "top-left" },
            children: [
              kit.part("takeaway", {
                name: `Point: ${keys[at]!}`,
                lead,
                support: support.trim(),
                marker: marker === "number" ? "number" : "none",
                number: at + 1,
              }),
            ],
          },
        ),
      ),
    }
  },
})
