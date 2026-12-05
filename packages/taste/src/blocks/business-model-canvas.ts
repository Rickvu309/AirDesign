import { itemOrder, type ListMarker, BlockPropertyError, filled, text, counts } from "../block-props.js"
import { type LayoutProps, columnFrame, gridFrame, originBox } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const limit = counts({ entries: 3 })
const bays = counts({ partners: 0, activities: 1, value: 2, relationships: 3, customers: 4 })
const advice = "Use one model per canvas and a few words per entry. Put alternatives on paired canvases."
const fill = { w: "fill", h: "fill" } as const
const share = { fr: 1 }
const gap = "{space.100}"

const entries = (sample: string) =>
  text(sample, `up to ${limit.entries} short entries, one per line, or empty when still to validate`)

function area(
  kit: Kit,
  field: string,
  title: string,
  written: string,
  cell: NonNullable<LayoutProps["cell"]>,
  marker: ListMarker,
) {
  const lines = written
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length > limit.entries)
    throw new BlockPropertyError(
      field,
      `business-model-canvas: keep at most ${limit.entries} entries in ${title}. ${advice}`,
    )
  return kit.part(
    "titled-box",
    {
      name: title,
      title,
      treatment: "panel",
      spacing: "list",
      emphasis: field === "value" ? "emphasised" : "default",
    },
    {
      sizing: fill,
      cell,
      children: [
        lines.length === 0
          ? kit.part("label", {
              name: `${title} entries`,
              text: "To be validated",
              size: "caption",
              emphasis: "muted",
            })
          : kit.part("list-item", {
              name: `${title} entries`,
              marker,
              text: lines.join("\n"),
              size: "caption",
              spacing: "compact",
            }),
      ],
    },
  )
}

export const businessModelCanvas = defineBlock({
  name: "business-model-canvas",
  need: "explain",
  layout: "grid",
  purpose: "Show how one business model creates, delivers and earns from its value.",
  guidance: `${advice} Leave an area empty to show To be validated. Use a value proposition or comparison for a narrower message.`,
  minimum: {
    default: { w: "{sizing.businessModelCanvas.regularMinimum.w}", h: "{sizing.businessModelCanvas.minimum.h}" },
    compact: { w: "{sizing.businessModelCanvas.minimum.w}", h: "{sizing.businessModelCanvas.minimum.h}" },
  },
  advice,
  variants: [],
  forms: ["default", "compact"],
  props: {
    heading: filled("Employers pay for on-site bike servicing", "the finding about how the model works"),
    partners: entries("Parts dealers\nBike shops"),
    activities: entries("Repairs\nInspections"),
    resources: entries("Mechanics\nVans"),
    value: entries("Repairs at work\nLess downtime"),
    relationships: entries("Account manager\nService reminders"),
    channels: entries("Direct sales\nHR referrals"),
    customers: entries("Office employers\nCampus operators"),
    costs: entries("Wages\nVan leases\nSpare parts"),
    revenue: entries("Annual contracts\nParts sales"),
    marker: itemOrder(),
  },
  build: (
    { heading, partners, activities, resources, value, relationships, channels, customers, costs, revenue, marker },
    kit,
    form,
  ) =>
    columnFrame(
      "Business model canvas",
      {
        box: originBox("{layout.region.body.w}", "{layout.region.body.h}"),
        sizing: { w: "fixed", h: "fixed" },
        gap: "{gap.related}",
      },
      [
        kit.part("header", { name: "Heading", text: heading, size: "small" }),
        columnFrame("Canvas", { sizing: fill, gap }, [
          gridFrame(
            "Operating model",
            {
              sizing: fill,
              columns: Object.values(bays).map((bay) =>
                bay === bays.customers
                  ? {
                      fr:
                        form === "compact"
                          ? "{sizing.business-model-canvas.compact-customer-share}"
                          : "{sizing.business-model-canvas.customer-share}",
                    }
                  : share,
              ),
              rows: [share, share],
              gap,
            },
            [
              area(kit, "partners", "Key Partners", partners, { row: 0, col: bays.partners, rowSpan: 2 }, marker),
              area(kit, "activities", "Key Activities", activities, { row: 0, col: bays.activities }, marker),
              area(kit, "resources", "Key Resources", resources, { row: 1, col: bays.activities }, marker),
              area(kit, "value", "Value Propositions", value, { row: 0, col: bays.value, rowSpan: 2 }, marker),
              area(
                kit,
                "relationships",
                "Customer Relationships",
                relationships,
                { row: 0, col: bays.relationships },
                marker,
              ),
              area(kit, "channels", "Channels", channels, { row: 1, col: bays.relationships }, marker),
              area(
                kit,
                "customers",
                "Customer Segments",
                customers,
                { row: 0, col: bays.customers, rowSpan: 2 },
                marker,
              ),
            ],
          ),
          gridFrame(
            "Financial model",
            {
              box: originBox(0, "{sizing.business-model-canvas.financial.h}"),
              sizing: { w: "fill", h: "fixed" },
              columns: [share, share],
              rows: [share],
              gap,
            },
            [
              area(kit, "costs", "Cost Structure", costs, { row: 0, col: 0 }, marker),
              area(kit, "revenue", "Revenue Streams", revenue, { row: 0, col: 1 }, marker),
            ],
          ),
        ]),
      ],
    ),
})
