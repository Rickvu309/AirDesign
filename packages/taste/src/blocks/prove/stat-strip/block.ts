import {
  advise,
  BlockPropertyError,
  type Item,
  items,
  keysOf,
  text,
  counts as itemCounts,
} from "../../../tree/index.js"
import { type Child, gridFrame, noPadding, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceLine } from "../../../families/charts/index.js"

type Figure = Item<"figure" | "label", "source" | "icon">

const counts = itemCounts({ fewest: 3, most: 5 })
const forms = ["strip", "compact"] as const

const sizes = {
  strip: { figure: "regular", label: "regular", icon: "medium" },
  compact: { figure: "small", label: "small", icon: "small" },
} as const

export const statStrip = defineBlock({
  name: "stat-strip",
  evidence: ["Several headline figures or status measures"],
  purpose: "Show headline facts of equal weight.",
  guidance:
    "Three to five facts that carry equal weight, each a short figure with its unit and a label of a few words. Keep a figure short, $1.2B rather than $1,234.5M, so it stays on one line. A figure you do not have reads n/a, with the reason in its label. Give every figure an icon or none. Give each figure its own source where the figures come from different places; where one source covers the strip, leave the sources empty and put it on the slide's source line. A narrow box draws the figures smaller.",
  layout: "grid",
  minimum: {
    strip: { w: "{sizing.statStrip.minimum.strip.w}" },
    compact: { w: "{sizing.statStrip.minimum.compact.w}" },
  },
  props: {
    figures: items(
      ["figure", "label"],
      [
        { figure: "$96M", label: "Online sales in FY26", source: "Finance close pack, Q4 2026", icon: "" },
        { figure: "1.9M", label: "Loyalty members in the Nordics", source: "CRM extract, December 2026", icon: "" },
        {
          figure: "4.6",
          label: "Average delivery rating out of 5",
          source: "Delivery survey, Nov 2026 (n=1,240)",
          icon: "",
        },
      ],
      { min: 1, max: 12 },
      ["source", "icon"],
      ". Give three to five figures.",
    ),
    focus: text(
      "",
      'the label of the figure the title is about, drawn in the accent with the others quiet; "" keeps every figure equal',
    ),
  },
  variants: [],
  forms,
  build: ({ figures, focus }, kit, form) => {
    if (figures.length < counts.fewest)
      advise(
        "figures",
        "block-count",
        `${String(figures.length)} figures make a thin strip; it reads best with ${String(counts.fewest)} to ${String(counts.most)}. For one headline figure use the kpi block, and for two put them side by side with comparison.`,
      )
    if (figures.length > counts.most)
      advise(
        "figures",
        "block-count",
        `${String(figures.length)} figures are more than the ${String(counts.most)} a strip reads well with. Keep the ${String(counts.most)} that carry the message, or split them into two named strips; a longer list belongs in a table.`,
      )
    if (focus !== "" && !figures.some(({ label }) => label === focus))
      throw new BlockPropertyError(
        "focus",
        `stat-strip: focus must be "" or one of ${figures.map(({ label }) => JSON.stringify(label)).join(", ")}`,
      )
    const emphasisOf = (label: string) => (focus === "" ? "default" : label === focus ? "emphasised" : "muted")
    const icons = figures.every(({ icon = "" }) => icon.trim() !== "")
    const size = sizes[form]
    const keys = keysOf(figures.map(({ label }) => label))
    const factOf = ({ figure, label, source = "", icon = "" }: Figure, at: number): Child => {
      const key = keys[at]!
      return kit.part(
        "rule",
        { name: `Figure: ${key}` },
        {
          cell: { row: 0, col: at },
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "column",
            gap: "{space.100}",
            padding: { ...noPadding, t: "{inset.card}" },
            align: "top-left",
          },
          children: [
            ...(icons ? [kit.part("icon-badge", { name: `Icon: ${key}`, icon, size: size.icon })] : []),
            kit.part("big-number", {
              name: `Number: ${key}`,
              text: figure,
              size: size.figure,
              emphasis: emphasisOf(label),
            }),
            kit.part("label", { name: `Label: ${key}`, text: label, size: size.label }),
            ...sourceLine(kit, source),
          ],
        },
      )
    }
    return gridFrame(
      "Stat strip",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        columns: figures.map(() => ({ fr: 1 })),
        rows: ["hug"],
        gap: "{gap.section}",
      },
      figures.map(factOf),
    )
  },
})
