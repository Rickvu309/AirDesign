import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { BlockPropertyError, filled, itemOrder, items, keysOf, text, counts as itemCounts } from "../block-props.js"
import type { ListMarker, Property } from "../block-props.js"
import { defineBlock } from "./define-block.js"

const counts = itemCounts({ fewest: 3, withSupport: 5, most: 9, leadWords: 20 })
const order = itemOrder()
const marker: Property<ListMarker | "plain"> = {
  ...order,
  accepts: (value): value is ListMarker | "plain" => value === "plain" || order.accepts(value),
}

const wordsIn = (words: string) => words.split(/\s+/).filter((word) => word !== "").length

const flat = { t: 0, r: 0, b: 0, l: 0 }
const leadLine = filled("")

function takeaway(
  kit: Kit,
  {
    name,
    lead,
    support,
    marker,
    number,
  }: { name: string; lead: string; support: string; marker: "number" | "bullet"; number: number },
): LayoutFrame {
  if (!leadLine.accepts(lead)) throw new BlockPropertyError("lead", `takeaway: lead must be ${leadLine.type}`)
  const gap = "{part.takeaway.gap}"
  const beside = "{part.takeaway.beside}"
  const bulletInset = "{part.takeaway.bullet.inset}"

  const badge = marker === "number" ? [kit.part("marker-number", { name: `${name} number`, number })] : []
  const statement = kit.part("list-item", {
    name: `${name} lead`,
    text: lead,
    size: "lead",
    presentation: marker === "bullet" ? "list" : "plain",
    lastWords: "together",
  })
  const note = support === "" ? [] : [kit.part("note", { name: `${name} support`, text: support, emphasis: "muted" })]
  const supporting: readonly Child[] =
    marker === "bullet" && note.length > 0
      ? [
          {
            type: "frame",
            name: `${name} support inset`,
            props: {
              sizing: { w: "fill", h: "hug" },
              layout: { mode: "column", gap: 0, padding: { ...flat, l: bulletInset }, align: "top-left" },
            },
            children: note,
          },
        ]
      : note
  return {
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: beside, padding: flat, align: "top-left" },
    },
    children: [
      ...badge,
      {
        type: "frame",
        name: `${name} words`,
        props: { sizing: { w: "fill", h: "hug" }, layout: { mode: "column", gap, padding: flat, align: "top-left" } },
        children: [statement, ...supporting],
      },
    ],
  }
}

export const takeaways = defineBlock({
  name: "takeaways",
  need: "state",
  purpose: "Sum up a section.",
  guidance:
    "Three to five points, each a conclusion its reader should keep in twenty words or fewer. A point's support holds the fact behind it; leave it empty to drop it. Six to nine points take leads only. Use bullets for independent points. Number ranked or sequential points and make the order clear. Give a title if the slide has no other heading.",
  layout: "sequence",
  minimum: ({ marker }) => ({
    w: marker === "number" ? "{sizing.takeaways.minimum.numbered.w}" : "{sizing.takeaways.minimum.w}",
  }),
  props: {
    title: text("", "heading for the takeaways, or empty if the slide already has one"),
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
          lead: "The two market leaders sell only in stores",
          support: "Together they account for 61% of the market",
        },
        {
          lead: "The stores pay back in 26 months, inside the 36-month limit",
          support: "A $14M outlay returns $6.5M of store profit a year",
        },
      ],
      { min: 1, max: 20 },
    ),
    marker,
  },
  variants: ["number"],
  build: ({ points, marker, title }, kit) => {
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
      children: [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title.trim(), size: "small" })]),
        ...points.map(({ lead, support }, at) =>
          kit.part(
            "rule",
            { name: `Takeaway: ${keys[at]!}` },
            {
              sizing: { w: "fill", h: "hug" },
              layout: { mode: "column", gap: 0, padding: { t: "{space.300}", r: 0, b: 0, l: 0 }, align: "top-left" },
              children: [
                takeaway(kit, {
                  name: `Point: ${keys[at]!}`,
                  lead,
                  support: support.trim(),
                  marker: marker === "number" ? "number" : "bullet",
                  number: at + 1,
                }),
              ],
            },
          ),
        ),
      ],
    }
  },
})
