import { advise, BlockPropertyError, choice, filled, gridMost, keysOf, text, counts } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import { plotted } from "../../../plotted-property.js"
import { rampFill, rampSteps } from "../../../tree/index.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { none as flat, tableGrid } from "../../../families/tables/index.js"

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
const zoneWords = { Monitor: "Monitor <8", Review: "Review 8–14", Act: "Act ≥15" }
const zoneOf = (priority: number) =>
  priority >= fixedFacts.riskMatrixActScore
    ? "Act"
    : priority >= fixedFacts.riskMatrixReviewScore
      ? "Review"
      : "Monitor"
const score = (value: number | null) => value === null || rampSteps.some((band) => band === value)

export const riskMatrix = defineBlock({
  name: "risk-matrix",
  evidence: ["Risks, impact and mitigation owners", "Named risks with likelihood and impact"],
  purpose: "Rank named risks by likelihood and impact to see which to act on first.",
  guidance:
    "Give 1 to 12 risks as [name, likelihood, impact], both scores from 1 (lowest) to 5 (highest). State the period for at least one occurrence. Use null for an unassessed score. Use the priority zones only when your method treats products below 8 as Monitor, 8 to 14 as Review, and 15 and above as Act.",
  layout: "grid",
  minimum: ({ risks }) => ({
    w: "{sizing.riskMatrix.minimum.w}",
    h: minimumHeights[Math.max(0, Math.min(risks.length, rules.most) - rules.baseRows)],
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
        { min: 1, max: gridMost.rows },
      ),
      type: "a list of [name, likelihood, impact] risks with different names, 1 to 12 reading best, scores from 1 to 5 or null. Use a risk register for more",
    },
  },
  variants: [],
  build: ({ title, subtitle, period, zones: method, risks }, kit) => {
    const window = `at least one event in ${period}`
    const context = [subtitle, window].filter(Boolean).join(", ")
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
      cells.set(at, there)
    }
    if (risks.length > rules.most)
      advise(
        "risks",
        "block-count",
        `${String(risks.length)} risks are more than the ${String(rules.most)} a matrix reads well with. Keep the risks to act on first, or use a risk register.`,
      )
    const [crowded, held] = [...cells].find(([, ids]) => ids.length > rules.perCell) ?? []
    if (held !== undefined)
      advise(
        "risks",
        "block-count",
        `${String(held.length)} risks share cell ${String(crowded)}, and a cell reads best with ${String(rules.perCell)} or fewer. Score them apart, or list them together in a risk register.`,
      )
    const named = new Map(
      zones.map((zone) => {
        const empty = rampSteps
          .flatMap((likelihood) =>
            rampSteps.map((impact) => ({ likelihood, impact, at: `${String(likelihood)} / ${String(impact)}` })),
          )
          .filter(({ likelihood, impact, at }) => zoneOf(likelihood * impact) === zone && !cells.has(at))
          .toSorted(
            (one, two) => (zone === "Monitor" ? 1 : -1) * (one.likelihood * one.impact - two.likelihood * two.impact),
          )
        return [zone, empty[0]?.at] as const
      }),
    )
    const inGrid = method !== "none" && zones.every((zone) => named.get(zone) !== undefined)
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
          rowFrame(
            `Impact band: ${String(impact)}`,
            {
              cell: { row, col: 0 },
              box: originBox("{layout.region.riskMatrix.impact.w}", 0),
              sizing: { w: "fixed", h: "fill" },
              padding: { ...flat, r: "{space.100}" },
              align: "center-right",
            },
            [
              kit.part("axis", {
                treatment: "ordinal",
                name: `Impact: ${String(impact)}`,
                text: `${impacts[row]} ${String(impact)}`,
                align: "right",
                fit: "hug",
              }),
            ],
          ) satisfies LayoutFrame,
          ...rampSteps.map((likelihood) => {
            const at = `${String(likelihood)} / ${String(impact)}`
            const zone = zoneOf(likelihood * impact)
            const ids = cells.get(at) ?? []
            const value =
              ids.length === 0
                ? inGrid && named.get(zone) === at
                  ? zone
                  : ""
                : ids.length < rules.perCell
                  ? ids.join(", ")
                  : ids.map((id, at) => (at === 0 ? id : `${at % 2 === 0 ? "\n" : " "}${id}`)).join("")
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
      rowFrame("Matrix and risk key", { sizing: { w: "fill", h: "fill" }, gap: "{gap.group}", padding: flat }, [
        columnFrame(
          "Matrix",
          {
            box: originBox("{layout.region.riskMatrix.grid.w}", 0),
            sizing: { w: "fixed", h: "fill" },
            gap: "{space.050}",
            padding: flat,
          },
          [
            kit.part("label", {
              name: "Impact axis",
              text: "Impact (1 lowest, 5 highest)",
              size: "caption",
              weight: "bold",
            }),
            grid,
          ],
        ),
        columnFrame("Risk key", { sizing: { w: "fill", h: "hug" }, padding: flat }, [
          kit.part("label", { name: "Key heading", text: "**Risks**", size: "caption" }),
          ...key,
          ...(method === "none"
            ? []
            : inGrid
              ? [
                  columnFrame(
                    "Priority",
                    { sizing: { w: "fill", h: "hug" }, padding: { ...flat, t: "{gap.related}" } },
                    [
                      kit.part("label", {
                        name: "Priority heading",
                        text: "**Priority by likelihood × impact**",
                        size: "caption",
                      }),
                      kit.part("label", {
                        name: "Priority note",
                        text: zones.map((zone) => zoneWords[zone].replace(" ", "\u00a0")).join(", "),
                        size: "caption",
                      }),
                    ],
                  ) satisfies LayoutFrame,
                ]
              : [
                  columnFrame(
                    "Priority",
                    { sizing: { w: "fill", h: "hug" }, padding: { ...flat, t: "{gap.related}" } },
                    [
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
                            words: zoneWords[zone],
                            props: { fill: rampFill("sequential", zoneSteps[zone]) },
                          })),
                        },
                        { sizing: { w: "fill", h: "hug" } },
                      ),
                    ],
                  ) satisfies LayoutFrame,
                ]),
        ]),
      ]),
      kit,
    )
  },
  advice: "Use a risk register when you need to include more risks, owners or mitigations.",
})
