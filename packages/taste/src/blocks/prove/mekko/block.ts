import type { LegendAnchor } from "../../../parts/index.js"
import { advise, BlockPropertyError, choice, keysOf, names, series, text, counts } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, plotFrame } from "../../../tree/index.js"
import { isStrong, rampFill, rampSteps } from "../../../tree/index.js"
import {
  chartFrame,
  plotLabelHeight,
  digitsOf,
  shown,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ fewest: 2, groups: 6, ordered: 5, parts: 4, listed: 64, tickCount: 4 })
const half = 1 / 2
const fractions = Array.from({ length: rules.tickCount + 1 }, (_, at) => at / rules.tickCount)
const ticks = {
  low: 0,
  high: 1,
  at: fractions,
  printed: fractions.map((value) => `${String(value * fixedFacts.percentPerWhole)}%`),
} as const
const axisTicks = (prefix: string) =>
  ticks.at.map((at, index) => ({ at, text: ticks.printed[index]!, name: `${prefix} ${String(index + 1)}` }))
const acrossTicks = (cuts: readonly number[], closeCuts: number) => {
  const kept: number[] = [ticks.low]
  for (const at of cuts.slice(1, -1)) {
    if (at - kept.at(-1)! >= closeCuts && ticks.high - at >= closeCuts) kept.push(at)
  }
  kept.push(ticks.high)
  return kept.map((at, index) => {
    const text = `${String(Math.round(at * fixedFacts.percentPerWhole))}%`
    return { at, text, name: `Across tick ${String(index + 1)}`, key: text }
  })
}
const advice = "Combine small groups or components as Other, or use stacked columns when only the shares matter."

export const mekko = defineBlock({
  name: "mekko",
  evidence: ["Several totals split into the same parts"],
  purpose: "Show the relative size of groups and how each group splits into the same additive components.",
  guidance:
    "Supply complete, nonnegative amounts in one unit. The width is the group total's share of the grand total and the height is the component's share of its group. Give components in the order they should appear from top to bottom. Use at most six groups, four components for categories or five for an ordered scale. Use a grouped bar for nonadditive inputs.",
  layout: "plot",
  labelsApart: true,
  minimum: { w: "{sizing.mekko.minimum.w}", h: "{sizing.mekko.minimum.h}" },
  props: {
    title: text("The East leads online sales, with half from home goods", titleMeaning),
    subtitle: text("Harbor Home online sales by region and category, United States, fiscal 2026, $M", subtitleMeaning),
    groups: series(
      [
        ["East", [240, 144, 96]],
        ["West", [128, 112, 80]],
        ["Central", [60, 90, 50]],
      ],
      { min: 1, max: rules.listed },
      "[group, amounts] rows, 2 to 6 reading best; one amount per component, all in the same unit",
    ),
    components: names(["Home goods", "Apparel", "Electronics"], { min: rules.fewest, max: rules.listed }),
    scale: choice(["categories", "ordered"], "categories"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
  },
  variants: [],
  advice,
  build: ({ source, title, subtitle, groups, components, scale, suffix }, kit) => {
    if (groups.length < rules.fewest)
      advise(
        "groups",
        "block-count",
        `1 group leaves no widths to compare; a mekko reads best with ${String(rules.fewest)} to ${String(rules.groups)}. Show one total and its parts in a composition bar.`,
      )
    if (groups.length > rules.groups)
      advise(
        "groups",
        "block-count",
        `${String(groups.length)} groups are more than the ${String(rules.groups)} a mekko reads well with. ${advice}`,
      )
    const labelHeight = kit.number("{layout.region.mekko.labelHeightShare}")
    const labelWidth = kit.number("{layout.region.mekko.labelWidthShare}")
    const most = scale === "ordered" ? rules.ordered : rules.parts
    if (components.length > most)
      advise(
        "components",
        "block-count",
        `${String(components.length)} components are more than the ${String(most)} a mekko reads well with on this scale. ${advice}`,
      )
    const ordered = groups.map(([name, values]) => {
      if (values.length !== components.length || values.some((value) => value === null))
        throw new BlockPropertyError(
          "groups",
          `mekko: ${name} has an incomplete composition. Supply an amount for each component before drawing the chart.`,
        )
      if (values.some((value) => value !== null && value < 0))
        throw new BlockPropertyError(
          "groups",
          "mekko: amounts must be nonnegative and additive. Use a grouped bar for signed or nonadditive inputs.",
        )
      const amounts = values.map((value) => value ?? 0)
      const total = amounts.reduce((sum, value) => sum + value, 0)
      if (total === 0 || !Number.isFinite(total))
        throw new BlockPropertyError(
          "groups",
          `mekko: ${name} must have a finite, positive total. Omit groups with a zero total or use a bar chart.`,
        )
      return { name, amounts, total }
    })
    const total = ordered.reduce((sum, group) => sum + group.total, 0)
    if (!Number.isFinite(total))
      throw new BlockPropertyError("groups", "mekko: use a larger reporting unit so the grand total is finite.")
    const digits = digitsOf(ordered.flatMap(({ amounts }) => amounts))
    const groupsKeys = keysOf(groups.map(([name]) => name))
    const partKeys = keysOf(components)
    const lastStep = rampSteps.length - 1
    const colors = components.map((_, at) =>
      rampFill(
        "sequential",
        rampSteps[
          components.length > rampSteps.length
            ? lastStep - (at % rampSteps.length)
            : lastStep - Math.round((at * lastStep) / (components.length - 1))
        ]!,
      ),
    )
    const entries = components.map((words, at) => ({
      part: "segment" as const,
      words,
      key: partKeys[at]!,
      label: `Component: ${partKeys[at]!}`,
      props: { ramp: colors[at]! },
    }))
    const plotW = kit.number("{layout.region.mekko.w}")
    const plotH = plotLabelHeight(kit)
    let runningTotal = 0
    const cuts = [ticks.low, ...ordered.map(({ total: group }) => (runningTotal += group) / total)]
    const anchors = ordered.map(({ amounts, total: group }, i) => {
      const from = cuts[i]!
      const to = cuts[i + 1]!
      const width = to - from
      const x = (from + to) * half
      let y = 1
      return amounts.map((value, at): LegendAnchor => {
        const share = value / group
        const centre = y - share * half
        y -= share
        return {
          place: { plot: { x, y: centre } },
          w: width * plotW,
          h: share * plotH,
          text: `${components[at]!}  ${String(Math.round(share * fixedFacts.percentPerWhole))}%`,
          side: "inside",
          on: isStrong(colors[at]!) ? "accent" : "page",
        }
      })
    })
    const unkeyed = () => {
      throw new BlockPropertyError(
        "components",
        `mekko: ${String(components.length)} components share ${String(rampSteps.length)} shades, so each needs its name printed inside a group, and no group has room for them all. ${advice}`,
      )
    }
    const {
      key,
      labels,
      group: namedGroup,
    } = kit.legendNames(entries, anchors, "square", components.length > rampSteps.length ? unkeyed : undefined)
    const plot = plotFrame(
      "Plot",
      {
        sizing: { w: "fill", h: "fill" },
        x: { kind: "linear", min: ticks.low, max: ticks.high },
        y: { kind: "linear", min: ticks.low, max: ticks.high },
        padding: { l: 0, r: 0, t: 0, b: 0 },
      },
      [
        ...ordered.flatMap(({ name, amounts, total: group }, i) => {
          const from = cuts[i]!
          const left = cuts[i + 1]!
          const x = [from, left] as const
          const groupKey = groupsKeys[i]!
          let top = 1
          return [
            ...amounts.flatMap((value, j) => {
              const high = top
              const share = value / group
              top = j === amounts.length - 1 ? 0 : high - share
              if (value === 0) return []
              const part = `${partKeys[j]!} in ${groupKey}`
              const ramp = colors[j]!
              return [
                kit.part("segment", { name: `Segment: ${part}`, ramp, on: "segment" }, { plot: { x, y: [top, high] } }),
                ...(i === namedGroup || share < labelHeight || left - from < labelWidth
                  ? []
                  : [
                      kit.part(
                        "value-label",
                        {
                          name: `Share: ${part}`,
                          text: `${String(Math.round(share * fixedFacts.percentPerWhole))}%`,
                          side: "inside",
                          on: isStrong(ramp) ? "accent" : "page",
                        },
                        { plot: { x: (from + left) * half, y: (top + high) * half } },
                      ),
                    ]),
              ]
            }),
            kit.part(
              "label",
              {
                name: `Group: ${groupKey}`,
                text: `**${name}**\n${shown(group, digits, suffix)}`,
                size: "caption",
                side: "below",
              },
              { plot: { x, y: 0 } },
            ),
            ...(i === 0
              ? []
              : [
                  kit.part(
                    "reference-line",
                    { name: `Boundary: ${groupKey}`, orientation: "vertical", emphasis: "muted" },
                    { plot: { x: from } },
                  ),
                ]),
          ]
        }),
        ...labels,
        kit.part("value-axis", { name: "Up", ticks: axisTicks("Tick"), side: "left", emphasis: "muted" }),
        kit.part("value-axis", {
          name: "Across",
          ticks: acrossTicks(cuts, kit.number("{layout.region.mekko.closeCuts}")),
          side: "top",
          emphasis: "muted",
        }),
      ],
    ) satisfies LayoutFrame
    const chart = columnFrame("Chart", { sizing: { w: "fill", h: "fill" }, gap: "{gap.related}" }, [
      kit.part("label", {
        name: "Across label",
        text: "Share of the total",
        size: "caption",
        emphasis: "muted",
        align: "right",
      }),
      plot,
    ])
    const frame = chartFrame("Mekko", "{layout.region.mekko.w}", { title, subtitle, source }, chart, kit, "", key)
    const box = frame.props?.box
    if (typeof box !== "object") throw new Error("mekko: the chart frame needs a box")
    return { ...frame, props: { ...frame.props, box: { ...box, h: "{sizing.mekko.h}" } } }
  },
})
