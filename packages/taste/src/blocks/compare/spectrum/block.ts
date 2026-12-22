import {
  advise,
  BlockPropertyError,
  filled,
  focusIn,
  gridMost,
  items,
  keysOf,
  text,
  counts,
} from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 3, most: 7 })
export const spectrum = defineBlock({
  name: "spectrum",
  evidence: ["Levels of an offer or positions on one scale"],
  purpose: "Place options along one scale between two opposite ends.",
  guidance:
    "Name the two opposite ends of one quality in left and right, such as Manual and Automated. Give three to seven positions in order from the left end, each with a short name and a one-line caption; the block spaces them evenly along a thick band and pins each to it. Set focus to the one position to single out, such as where we stand today, and the block marks it Current. Leave a position whose place is not known off the line and name it in the caption under the block. Positions in time go to the timeline, items scored on two criteria to the two-by-two.",
  layout: "sequence",
  minimum: { w: "{sizing.spectrum.minimum.w}" },
  props: {
    left: filled("Manual", "the left end of the scale"),
    right: filled("Automated", "the right end, the opposite of the left end"),
    items: items(
      ["name", "caption"],
      [
        { name: "Manual handling", caption: "Staff key in every claim" },
        { name: "Digital forms", caption: "Customers file online" },
        { name: "Rule-based triage", caption: "Rules route simple claims" },
        { name: "Assisted decisions", caption: "Model suggests, staff decide" },
        { name: "Full automation", caption: "Claims settle unaided" },
      ],
      { min: 2, max: gridMost.columns, best: "3 to 7" },
    ),
    focus: text("Rule-based triage", 'the one position to single out, or "" for none'),
  },
  variants: [],
  build: ({ left, right, items: positions, focus }, kit) => {
    const keys = keysOf(positions.map(({ name }) => name))
    const wanted = focusIn(
      "spectrum",
      focus.trim(),
      positions.map(({ name }) => name.trim()),
    )
    const blank = positions.findIndex(({ name }) => name.trim() === "")
    if (blank >= 0)
      throw new BlockPropertyError(
        "items",
        `spectrum: position ${String(blank + 1)} has no name. Name every position on the line.`,
      )
    const count = positions.length
    if (count < rules.fewest || count > rules.most)
      advise(
        "items",
        "block-count",
        count < rules.fewest
          ? "2 positions make a thin spectrum; it reads best with three to seven. Add the position between them, or use the comparison block."
          : `${String(count)} positions are more than the ${String(rules.most)} a spectrum reads well with. Group neighbouring positions into at most three named tiers, or cut to the positions the message needs.`,
      )
    const half = Math.ceil(count / 2)
    const pole = (words: string, at: number, span: number, align: "left" | "right"): Child =>
      rowFrame(
        align === "left" ? "Left end" : "Right end",
        {
          cell: { row: 0, col: at, colSpan: span },
          sizing: { w: "fill", h: "hug" },
          align: align === "left" ? "bottom-left" : "bottom-right",
        },
        [kit.part("label", { name: "Words", text: words, size: "small", align, fit: "hug" })],
      )
    const band = kit.part("track", { name: "Band", treatment: "band" }, { cell: { row: 1, col: 0, colSpan: count } })
    const lit = (at: number) => wanted !== "" && positions[at]!.name.trim() === wanted
    const pins = positions.map((_, at): Child =>
      rowFrame(
        `Pin: ${keys[at]!}`,
        { cell: { row: 1, col: at }, sizing: { w: "fill", h: "fill" }, align: "center-center" },
        [kit.part("point", { name: "Point", treatment: "pin", emphasis: lit(at) ? "emphasised" : "default" })],
      ),
    )
    const words = positions.map(({ name, caption }, at): Child =>
      columnFrame(
        `Position: ${keys[at]!}`,
        {
          cell: { row: 2, col: at },
          sizing: { w: "fill", h: "hug" },
          gap: "{space.100}",
          padding: { ...noPadding, l: "{space.100}", r: "{space.100}" },
          align: "top-center",
        },
        [
          kit.part("label", {
            name: "Name",
            text: name.trim(),
            size: "small",
            align: "center",
            emphasis: lit(at) ? "emphasised" : "default",
          }),
          ...(caption.trim() === ""
            ? []
            : [
                kit.part("caption", {
                  name: "Caption",
                  text: caption.trim(),
                  size: "compact",
                  ink: "inherit",
                  align: "center",
                }),
              ]),
          ...(lit(at) ? [kit.part("tag", { name: "Current", text: "Current", emphasis: "emphasised" })] : []),
        ],
      ),
    )
    return gridFrame(
      "Spectrum",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        columns: positions.map(() => ({ fr: 1 })),
        rows: ["hug", "hug", "hug"],
        gap: "{space.200}",
      },
      [pole(left, 0, half, "left"), pole(right, half, count - half, "right"), band, ...pins, ...words],
    )
  },
  advice: "Group neighbouring positions into at most three named tiers, or cut to the positions the message needs.",
})
