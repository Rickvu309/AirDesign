import { propOf, readNodeId } from "@airdesign/doom"
import { advise, BlockPropertyError, filled, keysOf, rows, text, level, counts } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { niceTickStep } from "../../../tree/index.js"
import { type LayoutFrame, noPadding, plotFrame, rowFrame } from "../../../tree/index.js"
import { chartFrame, conciseValue, ordered, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const limits = counts({ most: 9, vitalMost: 24, baseWidthCauses: 6, defaultVital: 3, ticks: 4 })
const widerMinimums = [
  "{sizing.pareto.minimum.causes7.w}",
  "{sizing.pareto.minimum.causes8.w}",
  "{sizing.pareto.minimum.causes9.w}",
] as const
const half = 1 / 2
const leadingCauses = (vital: number) => (vital === 1 ? "the top cause" : `the first ${String(vital)}`)

export const pareto = defineBlock({
  name: "pareto",
  evidence: ["A result and its measured or possible drivers"],
  purpose: "Rank causes and show how much of the total the leading causes account for.",
  guidance:
    'Give 2 to 9 mutually exclusive causes, up to 6 on a 4:3 slide. Set vital to the number of leading causes to mark, or use 0 for up to three. Combine small causes as "Other" and use a ranked bar for unrelated quantities. If a cause is unknown, say what the known cases cover in note.',
  layout: "plot",
  minimum: ({ causes }) => ({
    w: widerMinimums[Math.min(causes.length, limits.most) - limits.baseWidthCauses - 1] ?? "{sizing.pareto.minimum.w}",
    h: "{sizing.pareto.minimum.h}",
  }),
  props: {
    title: text("Three causes account for 74% of late dispatches", titleMeaning),
    subtitle: text("Primary cause of each late dispatch, Leeds distribution centre, July 2026", subtitleMeaning),
    causes: rows([
      ["Stock shortage", 72],
      ["Label reprint", 44],
      ["Carrier handoff", 32],
      ["Late packing", 22],
      ["Address check", 18],
      ["Other", 12],
    ]),
    unit: filled("Late dispatches", "the unit on the left scale"),
    vital: level(0, limits.vitalMost),
    note: text("", "coverage of the known cases when a count is null, or a note on the cause names"),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, causes, unit, vital: givenVital, note }, kit) => {
    if (causes.length > limits.most)
      advise(
        "causes",
        "block-count",
        `${String(causes.length)} causes are more than the ${String(limits.most)} a Pareto chart reads well with. Group the smallest causes as Other.`,
      )
    const nameReach = causes.length > limits.most ? half - kit.number("{layout.region.pareto.nameInsetShare}") : half
    if (causes.some(([, value]) => value !== null && value < 0))
      throw new BlockPropertyError(
        "causes",
        "pareto: give nonnegative contributions to a single total. Use a ranked bar for unrelated quantities.",
      )
    if (causes.some(([, value]) => value === null) && note.trim() === "")
      throw new BlockPropertyError("note", "pareto: say what the known cases cover in note.")
    const ranked = ordered(causes, "ranked").flatMap(([name, value]) => (value === null ? [] : [{ name, value }]))
    const total = ranked.reduce((sum, { value }) => sum + value, 0)
    if (ranked.length < 2 || total <= 0 || !Number.isFinite(total))
      throw new BlockPropertyError("causes", "pareto: give at least two known causes with a positive total.")
    const vital = givenVital || Math.min(limits.defaultVital, ranked.length - 1)
    const leading = ranked.slice(0, vital)
    if (leading.length === ranked.length || leading.some(({ name }) => name === "Other"))
      throw new BlockPropertyError(
        "vital",
        "pareto: choose fewer leading causes than the number of known causes and keep Other out of the leading group.",
      )

    const keys = keysOf(ranked.map(({ name }) => name))
    let running = 0
    const cumulative = ranked.map(({ value }) => (running += value))
    const at = cumulative[vital - 1]!
    const share = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 }).format(at / total)
    const countStep = niceTickStep(total)
    const plot: LayoutFrame = plotFrame(
      "Plot",
      {
        sizing: { w: "fill", h: "fill" },
        x: { kind: "band", count: ranked.length, share: "{chart.stackShare}", max: "{chart.stackMax}" },
        y: { kind: "linear", min: 0, max: total },
        padding: noPadding,
      },
      [
        kit.part("value-axis", {
          ticks: Array.from({ length: limits.ticks + 1 }, (_, i) => i * countStep)
            .filter((at) => at <= total)
            .map((at, i) => ({
              at,
              text: conciseValue(at),
              name: `Count tick ${String(i)}`,
              gridlineName: `Gridline ${String(i)}`,
            })),
          gridlines: "all",
        }),
        kit.part("value-axis", {
          side: "right",
          ticks: Array.from({ length: limits.ticks + 1 }, (_, i) => ({
            at: (i / limits.ticks) * total,
            text: `${String((i / limits.ticks) * fixedFacts.percentPerWhole)}%`,
            name: `Share tick ${String(i)}`,
            key: `Share ${String(i)}`,
          })),
        }),
        ...ranked.flatMap(({ name, value }, i) => {
          const key = keys[i]!
          return [
            ...(value === 0
              ? []
              : [
                  kit.part(
                    "bar",
                    { name: `Bar: ${key}`, orientation: "vertical", emphasis: i < vital ? "default" : "muted" },
                    { plot: { x: i, y: [0, value] } },
                  ),
                ]),
            kit.part(
              "label",
              { name: `Cause: ${key}`, text: name, size: "caption", side: "below" },
              { plot: { x: [i - nameReach, i + nameReach], y: 0 } },
            ),
          ]
        }),
        kit.part("value-axis", {
          side: "bottom",
          ticks: [],
          baseline: "default",
          baselineAt: 0,
          baselineName: "Baseline",
        }),
        kit.part("line", {
          name: "Cumulative share",
          on: "columns",
          points: [[0, 1], ...cumulative.map((value, i) => [(i + 1) / ranked.length, 1 - value / total])],
        }),

        kit.part(
          "reference-line",
          { name: "Leading causes guide", orientation: "vertical" },
          { plot: { x: vital - half, y: [0, total] } },
        ),
        kit.part("point", { name: "Vital marker" }, { plot: { x: vital - half, y: at } }),
        kit.part(
          "value-label",
          {
            name: "Vital share",
            text: `**${share}** from ${leadingCauses(vital)}`,
            from: "series",
            side: "above",
          },
          { plot: { x: vital - half, y: total } },
        ),
      ],
    )
    const scales: LayoutFrame = rowFrame(
      "Scale titles",
      { sizing: { w: "fill", h: "hug" }, padding: noPadding, align: "center-left" },
      [
        kit.part("label", { name: "Count scale", text: unit, size: "caption" }),
        kit.part("label", { name: "Share scale", text: "Cumulative percentage", size: "caption", align: "right" }),
      ],
    )
    return chartFrame("Pareto chart", "{layout.region.body.w}", { title, subtitle, source }, plot, kit, note, scales)
  },
  fit: ({ doom, drawn, variables }) => {
    const root = doom.nodes.get(readNodeId(drawn.id)!)
    const minimum = propOf(root, "sizing")?.minW ?? 0
    if (minimum > Number(variables["layout.region.body.w"]))
      throw new BlockPropertyError(
        "causes",
        "pareto: use at most 6 causes on a 4:3 slide. Group the smallest causes as Other.",
      )
  },
  advice: "Use shorter names or group the smallest causes as Other.",
})
