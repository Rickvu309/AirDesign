import {
  advise,
  BlockPropertyError,
  choice,
  counts,
  emphases,
  emphasis,
  items,
  keysOf,
  text,
  type Emphasis,
  type Item,
} from "../../../tree/index.js"
import { type PartNode, type Place, gridFrame, noPadding, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 2, most: 4, listed: 12 })

type Figure = Item<"value" | "label" | "reference">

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
      layout: { mode: "column", gap: "{space.100}", padding: { ...noPadding, t: "{inset.card}" }, align: "top-left" },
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
  evidence: ["One figure and its benchmark or limits"],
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
      { min: 1, max: rules.listed },
      [],
      `${String(rules.fewest)} to ${String(rules.most)} read best; used in the row variant, with a signed comparison or benchmark for each figure`,
    ),
    focus: text(
      "",
      'in the row variant, the label of the figure the title is about, drawn in the accent with the others quiet; "" keeps every figure equal',
    ),
  },
  variants: [...emphases, "row"],
  build: ({ value, label, reference, emphasis, variant, figures, focus }, kit) => {
    if (variant === "single" && focus !== "")
      throw new BlockPropertyError(
        "focus",
        'kpi: focus picks a figure in the row variant; for one figure use emphasis and give focus ""',
      )
    if (variant === "single")
      return metric(
        kit,
        "KPI",
        { value, label, reference },
        emphasis,
        {
          box: originBox("{layout.region.kpi.w}", 0),
          sizing: { w: "fixed", h: "hug" },
        },
        label.trim() || undefined,
      )
    if (focus !== "" && !figures.some((figure) => figure.label === focus))
      throw new BlockPropertyError(
        "focus",
        `kpi: focus must be "" or one of ${figures.map((figure) => JSON.stringify(figure.label)).join(", ")}`,
      )
    if (figures.length < rules.fewest)
      advise(
        "figures",
        "block-count",
        `1 figure makes no row; it reads best with ${String(rules.fewest)} to ${String(rules.most)}. Use the single variant for one figure.`,
      )
    if (figures.length > rules.most)
      advise(
        "figures",
        "block-count",
        `${String(figures.length)} figures are more than the ${String(rules.most)} a KPI row reads well with. Keep the ${String(rules.most)} that carry the message, or list them all in a table.`,
      )
    const keys = keysOf(figures.map((figure) => figure.label))
    return gridFrame(
      "KPI row",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        columns: figures.map(() => ({ fr: 1 })),
        rows: ["hug"],
        gap: "{gap.group}",
      },
      figures.map((figure, col) => {
        const label = figure.label.trim()
        const key =
          label !== "" && figures.filter((other) => other.label.trim() === label).length === 1 ? label : undefined
        return metric(
          kit,
          keys[col]!,
          figure,
          focus === "" ? emphasis : figure.label === focus ? "emphasised" : "muted",
          { cell: { row: 0, col }, sizing: { w: "fill", h: "hug" } },
          key,
        )
      }),
    )
  },
})
