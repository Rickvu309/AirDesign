import { type Child, type LayoutFrame, columnFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import {
  advise,
  BlockPropertyError,
  filled,
  itemOrder,
  items,
  keysOf,
  text,
  counts as itemCounts,
} from "../../../tree/index.js"
import type { ListMarker, Property } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const counts = itemCounts({ fewest: 3, withSupport: 5, most: 9, leadWords: 20 })
const order = itemOrder()
const marker: Property<ListMarker | "plain"> = {
  ...order,
  accepts: (value): value is ListMarker | "plain" => value === "plain" || order.accepts(value),
}

const wordsIn = (words: string) => words.split(/\s+/).filter((word) => word !== "").length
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
          columnFrame(
            `${name} support inset`,
            { sizing: { w: "fill", h: "hug" }, padding: { ...noPadding, l: bulletInset } },
            note,
          ),
        ]
      : note
  return rowFrame(name, { sizing: { w: "fill", h: "hug" }, gap: beside }, [
    ...badge,
    columnFrame(`${name} words`, { sizing: { w: "fill", h: "hug" }, gap }, [statement, ...supporting]),
  ])
}

export const takeaways = defineBlock({
  name: "takeaways",
  evidence: ["Findings and what they mean"],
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
    if (points.length < counts.fewest)
      advise(
        "points",
        "block-count",
        `${String(points.length)} given, and takeaways read best with ${String(counts.fewest)} to ${String(counts.most)} points. Put fewer in a statement block.`,
      )
    if (points.length > counts.most)
      advise(
        "points",
        "block-count",
        `${String(points.length)} points are more than the ${String(counts.most)} takeaways read well with. Split them across two slides.`,
      )
    points.forEach(({ lead }, at) => {
      if (wordsIn(lead) > counts.leadWords)
        advise(
          `points.${String(at)}.lead`,
          "block-words",
          `point ${String(at + 1)}'s lead has ${String(wordsIn(lead))} words, and one reads best at ${String(counts.leadWords)} or fewer. Cut it to the conclusion and move the rest to its support.`,
        )
    })
    const supported = points.some(({ support }) => support.trim() !== "")
    const split = points.length > (supported ? counts.withSupport : counts.most)
    if (supported && points.length > counts.withSupport)
      advise(
        "points",
        "block-form",
        `${String(points.length)} points with support crowd the slide; past ${String(counts.withSupport)}, takeaways read best as leads only. Empty every support, or keep ${String(counts.withSupport)} points.`,
      )
    const keys = keysOf(points.map(({ lead }) => lead))
    const heading = title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title.trim() })]
    const rows = points.map(({ lead, support }, at) =>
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
    )
    const half = Math.ceil(rows.length / 2)
    return columnFrame(
      "Takeaways",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        ...heading,
        ...(split
          ? [
              rowFrame("Columns", { sizing: { w: "fill", h: "hug" }, gap: "{gap.section}" }, [
                columnFrame(
                  "First points",
                  { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" },
                  rows.slice(0, half),
                ),
                columnFrame("Later points", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" }, rows.slice(half)),
              ]),
            ]
          : rows),
      ],
    )
  },
})
