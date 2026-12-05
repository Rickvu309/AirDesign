import { BlockPropertyError, choice, filled, keysOf, text, counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import { plotted } from "../plotted-property.js"
import { rampFill, rampSteps } from "../ramps.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { none as flat, tableGrid } from "./table.js"

const rules = counts({ most: 12, perCell: 3, baseRows: 6 })
const minimumHeights = [
  "{sizing.riskMatrix.minimum.h}",
  "{sizing.riskMatrix.minimum.rows7.h}",
  "{sizing.riskMatrix.minimum.rows8.h}",
  "{sizing.riskMatrix.minimum.rows9.h}",
  "{sizing.riskMatrix.minimum.rows10.h}",
  "{sizing.riskMatrix.minimum.rows11.h}",
  "{sizing.riskMatrix.minimum.rows12.h}",
] as const
const impacts = ["Catastrophic", "Significant", "Moderate", "Limited", "Minor"]
const bands = [...rampSteps].reverse()
const [lightest, , middle, , strongest] = rampSteps
const zoneSteps = { Monitor: lightest, Review: middle, Act: strongest }
const zones = ["Monitor", "Review", "Act"] as const
const score = (value: number | null) => value === null || rampSteps.some((band) => band === value)

export const riskMatrix = defineBlock({
  name: "risk-matrix",
  need: "compare",
  purpose: "Rank named risks by likelihood and impact to see which to act on first.",
  guidance:
    "Give 1 to 12 risks as [name, likelihood, impact], both scores from 1 (lowest) to 5 (highest). State the period for at least one occurrence. Use null for an unassessed score. Use the priority zones only when your method treats products below 8 as Monitor, 8 to 14 as Review, and 15 and above as Act.",
  layout: "grid",
  minimum: ({ risks }) => ({
    w: "{sizing.riskMatrix.minimum.w}",
    h: minimumHeights[Math.max(0, risks.length - rules.baseRows)],
  }),
  props: {
    title: text("Three grocery supply risks need action", titleMeaning),
    subtitle: text("Supply risk ratings", subtitleMeaning),
    period: filled("the next 12 months", "the time window for at least one occurrence"),
    zones: choice(["product", "none"], "product"),
    risks: {
      ...plotted(
        [
          ["Cold-store outage", 3, 5],
          ["Carrier capacity loss", 4, 4],
          ["Supplier shortfall", 4, 4],
          ["Depot congestion", 4, 2],
          ["Stock record error", 3, 3],
          ["Weather closure", 2, 1],
        ],
        { min: 1, max: rules.most },
      ),
      type: "a list of 1 to 12 [name, likelihood, impact] risks with different names, scores from 1 to 5 or null. Use a risk register for more than 12",
    },
  },
  variants: [],
  build: ({ title, subtitle, period, zones: method, risks }, kit) => {
    const window = `at least one event in ${period}`
    const context = [subtitle, window].filter(Boolean).join(" · ")
    const cells = new Map<string, string[]>()
    const key: Child[] = []
    const keys = keysOf(risks.map(([name]) => name))
    for (const [index, [name, likelihood, impact]] of risks.entries()) {
      if (!score(likelihood) || !score(impact))
        throw new BlockPropertyError(
          "risks",
          "Give likelihood and impact scores from 1 to 5, or null for unassessed. Use a risk register for another scale.",
        )
      const id = `R${String(index + 1)}`
      const assessed = likelihood !== null && impact !== null
      key.push(
        kit.part("label", {
          name: `Risk: ${keys[index]!}`,
          text: assessed ? `${id}  ${name}` : `${id}  ${name} (Unassessed)`,
          size: "caption",
          emphasis: assessed ? "default" : "muted",
        }),
      )
      if (!assessed) continue
      const at = `${String(likelihood)} / ${String(impact)}`
      const there = cells.get(at) ?? []
      there.push(id)
      if (there.length > rules.perCell)
        throw new BlockPropertyError(
          "risks",
          `Cell ${at} holds more than three risks. Use a risk register to list them together.`,
        )
      cells.set(at, there)
    }
    const grid = tableGrid({
      name: "Risk grid",
      sizing: { w: "fill", h: "fill" },
      columns: ["hug", ...rampSteps.map(() => ({ fr: 1 }))],
      rows: [...rampSteps.map(() => ({ fr: 1 })), "hug", "hug"],
      gap: "{space.050}",
      cells: (row) => {
        if (row === bands.length + 1)
          return [
            kit.part(
              "label",
              {
                name: "Likelihood axis",
                text: "Likelihood (1 lowest, 5 highest)",
                size: "caption",
                weight: "bold",
                align: "center",
              },
              { cell: { row, col: 1, colSpan: rampSteps.length } },
            ),
          ]
        const impact = bands[row]
        if (impact === undefined)
          return rampSteps.map((likelihood) =>
            kit.part(
              "axis",
              {
                treatment: "ordinal",
                name: `Likelihood: ${String(likelihood)}`,
                text: String(likelihood),
                align: "center",
              },
              { cell: { row, col: likelihood }, sizing: { w: "fill", h: "hug" } },
            ),
          )
        return [
          {
            type: "frame",
            name: `Impact band: ${String(impact)}`,
            props: {
              cell: { row, col: 0 },
              box: {
                x: 0,
                y: 0,
                w: "{layout.region.riskMatrix.impact.w}",
                h: 0,
                rotation: 0,
                flipH: false,
                flipV: false,
              },
              sizing: { w: "fixed", h: "fill" },
              layout: { mode: "row", gap: 0, padding: { ...flat, r: "{space.100}" }, align: "center-right" },
            },
            children: [
              kit.part("axis", {
                treatment: "ordinal",
                name: `Impact: ${String(impact)}`,
                text: `${impacts[row]} ${String(impact)}`,
                align: "right",
                fit: "hug",
              }),
            ],
          } satisfies LayoutFrame,
          ...rampSteps.map((likelihood) => {
            const at = `${String(likelihood)} / ${String(impact)}`
            const priority = likelihood * impact
            const zone =
              priority >= fixedFacts.riskMatrixActScore
                ? "Act"
                : priority >= fixedFacts.riskMatrixReviewScore
                  ? "Review"
                  : "Monitor"
            const ids = cells.get(at) ?? []
            const value =
              ids.length === rules.perCell ? `${ids.slice(0, -1).join(" ")}\n${ids.at(-1)}` : ids.join(" · ")
            return kit.part(
              "cell",
              { name: `Risk slot: ${at}`, role: "grid-slot" },
              {
                cell: { row, col: likelihood },
                sizing: { w: "fill", h: "fill" },
                layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
                children: [
                  kit.part("heat-cell", {
                    name: `Cell: ${at}`,
                    value,
                    fill: method === "none" ? "empty" : rampFill("sequential", zoneSteps[zone]),
                  }),
                ],
              },
            )
          }),
        ]
      },
    })
    return chartFrame(
      "Risk matrix",
      "{layout.region.riskMatrix.w}",
      { title, subtitle: context },
      {
        type: "frame",
        name: "Matrix and risk key",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "top-left" },
        },
        children: [
          {
            type: "frame",
            name: "Matrix",
            props: {
              box: {
                x: 0,
                y: 0,
                w: "{layout.region.riskMatrix.grid.w}",
                h: 0,
                rotation: 0,
                flipH: false,
                flipV: false,
              },
              sizing: { w: "fixed", h: "fill" },
              layout: { mode: "column", gap: "{space.050}", padding: flat, align: "top-left" },
            },
            children: [
              kit.part("label", {
                name: "Impact axis",
                text: "Impact (1 lowest, 5 highest)",
                size: "caption",
                weight: "bold",
              }),
              grid,
            ],
          },
          {
            type: "frame",
            name: "Risk key",
            props: {
              sizing: { w: "fill", h: "hug" },
              layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
            },
            children: [
              kit.part("label", { name: "Key heading", text: "**Risks**", size: "caption" }),
              ...key,
              ...(method === "none"
                ? []
                : [
                    {
                      type: "frame",
                      name: "Priority",
                      props: {
                        sizing: { w: "fill", h: "hug" },
                        layout: { mode: "column", gap: 0, padding: { ...flat, t: "{gap.related}" }, align: "top-left" },
                      },
                      children: [
                        kit.part("label", {
                          name: "Priority heading",
                          text: "**Priority by likelihood × impact**",
                          size: "caption",
                        }),
                        kit.part(
                          "legend",
                          {
                            name: "Priority key",
                            flow: "column",
                            entries: zones.map((zone) => ({
                              part: "heat-cell",
                              words: zone === "Monitor" ? "Monitor <8" : zone === "Review" ? "Review 8–14" : "Act ≥15",
                              props: { fill: rampFill("sequential", zoneSteps[zone]) },
                            })),
                          },
                          { sizing: { w: "fill", h: "hug" } },
                        ),
                      ],
                    } satisfies LayoutFrame,
                  ]),
            ],
          },
        ],
      },
      kit,
    )
  },
  advice: "Use a risk register when you need to include more risks, owners or mitigations.",
})
