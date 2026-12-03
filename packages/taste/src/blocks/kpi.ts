import { choice, emphases, emphasis, items, keysOf, text, type Emphasis, type Item } from "../block-props.js"
import type { PartNode, Place } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

type Figure = Item<"value" | "label" | "reference">

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

function metric(
  kit: Kit,
  name: string,
  { value, label, reference }: Figure,
  emphasis: Emphasis,
  at: Place,
  key: string | undefined,
) {
  const keyed = (part: PartNode): PartNode =>
    key === undefined ? part : { ...part, key: JSON.stringify([key, part.name]) }
  return kit.part(
    "rule",
    { name },
    {
      ...at,
      layout: { mode: "column", gap: "{space.100}", padding: { ...flat, t: "{inset.card}" }, align: "top-left" },
      children: [
        keyed(kit.part("big-number", { name: "Number", text: value, emphasis })),
        keyed(kit.part("label", { name: "Measure", text: label })),
        keyed(kit.part("delta", { name: "Reference", comparison: reference })),
      ],
    },
  )
}

export const kpi = defineBlock({
  name: "kpi",
  need: "prove",
  purpose: "Benchmark a metric or a few related metrics.",
  layout: "sequence",
  minimum: ({ variant, figures }, _form, kit) => {
    if (variant === "single") return { w: "{sizing.kpi.minimum.w}" }
    const figureWidth = Math.max(...figures.map(({ value }) => kit.labelSize(value, "bigNumber").w))
    const columnWidth = figureWidth * kit.number("{sizing.kpi.row.figureWidthReserve}")
    const gap = kit.number("{gap.group}")
    return { w: Math.ceil(figures.length * columnWidth + (figures.length - 1) * gap) }
  },
  props: {
    value: text("41%"),
    label: text("Gross margin in the Nordics"),
    reference: text("+6 pts vs 35% target, +12 pts vs FY25"),
    emphasis,
    variant: choice(["single", "row"], "single"),
    figures: items(
      ["value", "label", "reference"],
      [
        { value: "41%", label: "Gross margin", reference: "+6 pts vs target" },
        { value: "$18M", label: "Quarterly revenue", reference: "+$2M vs plan" },
      ],
      { min: 2, max: 4 },
      [],
      "used in the row variant, with a signed comparison or benchmark for each figure",
    ),
  },
  variants: [...emphases, "row"],
  build: ({ value, label, reference, emphasis, variant, figures }, kit) => {
    if (variant === "single")
      return metric(
        kit,
        "KPI",
        { value, label, reference },
        emphasis,
        {
          box: { x: 0, y: 0, w: "{layout.region.kpi.w}", h: 0, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "hug" },
        },
        label.trim() || undefined,
      )
    const keys = keysOf(figures.map((figure) => figure.label))
    return {
      type: "frame",
      name: "KPI row",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns: figures.map(() => ({ fr: 1 })),
          rows: ["hug"],
          gap: "{gap.group}",
          padding: flat,
        },
      },
      children: figures.map((figure, col) => {
        const label = figure.label.trim()
        const key =
          label !== "" && figures.filter((other) => other.label.trim() === label).length === 1 ? label : undefined
        return metric(
          kit,
          keys[col]!,
          figure,
          emphasis,
          { cell: { row: 0, col }, sizing: { w: "fill", h: "hug" } },
          key,
        )
      }),
    }
  },
})
