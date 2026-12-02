import { BlockPropertyError, type Item, items, keysOf, counts as itemCounts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"

type Figure = Item<"figure" | "label", "source" | "icon">

const counts = itemCounts({ fewest: 3, most: 5 })
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const forms = ["strip", "compact"] as const

const sizes = {
  strip: { figure: "regular", label: "regular", icon: "medium" },
  compact: { figure: "small", label: "small", icon: "small" },
} as const

export const statStrip = defineBlock({
  name: "stat-strip",
  need: "prove",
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
          source: "Customer survey, November 2026 (n=1,240)",
          icon: "",
        },
      ],
      { min: 1, max: 12 },
      ["source", "icon"],
      ". Give three to five figures.",
    ),
  },
  variants: [],
  forms,
  build: ({ figures }, kit, form) => {
    if (figures.length < counts.fewest)
      throw new BlockPropertyError(
        "figures",
        "stat-strip: give three to five figures of equal weight. For one headline figure use the kpi block, and for two put them side by side with comparison.",
      )
    if (figures.length > counts.most)
      throw new BlockPropertyError(
        "figures",
        "stat-strip: show at most five figures. Keep the five that carry the message, or split them into two named strips; a longer list belongs in a table.",
      )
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
            padding: { ...none, t: "{inset.card}" },
            align: "top-left",
          },
          children: [
            ...(icons ? [kit.part("icon-badge", { name: `Icon: ${key}`, icon, size: size.icon })] : []),
            kit.part("big-number", { name: `Number: ${key}`, text: figure, size: size.figure }),
            kit.part("label", { name: `Label: ${key}`, text: label, size: size.label }),
            ...(source.trim() === ""
              ? []
              : [kit.part("label", { name: `Source: ${key}`, text: source, size: "caption", emphasis: "muted" })]),
          ],
        },
      )
    }
    return {
      type: "frame",
      name: "Stat strip",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns: figures.map(() => ({ fr: 1 })),
          rows: ["hug"],
          gap: "{gap.section}",
          padding: none,
        },
      },
      children: figures.map(factOf),
    }
  },
})
