import type { LegendAnchor } from "../parts/legend.js"
import { BlockPropertyError, choice, filled, keysOf, reference, series, text, counts } from "../block-props.js"
import { drawBlock, type LayoutFrame, type Place } from "../block-tree.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ denominator: 100, columns: 10 })
const flat = { t: 0, r: 0, b: 0, l: 0 }
const advice = "Use a whole count on a stated denominator, or use a bar or value label."

type Shape = "circle" | "square"

function pictogramUnit(name: string, shape: Shape, filled: boolean, cell?: Place["cell"]) {
  const size = "{part.pictogram-unit.size}"
  return drawBlock({
    type: "shape",
    name,
    props: {
      box: { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
      geometry: shape === "circle" ? { kind: "ellipse" } : { kind: "rect" },
      fills: filled ? [{ kind: "solid", color: { var: "accent1" } }] : [],
      ...(filled
        ? {}
        : {
            strokes: [{ kind: "solid", color: { var: "text2" } }],
            stroke: { weight: "{part.pictogram-unit.edge}", align: "inside", dash: "solid" },
          }),
      ...(cell === undefined ? {} : { cell }),
    },
  })
}

function arrayOf(key: string, count: number, total: number, shape: Shape): LayoutFrame {
  const columns = Math.min(total, rules.columns)
  return {
    type: "frame",
    name: `Array: ${key}`,
    props: {
      sizing: { w: "hug", h: "hug" },
      layout: {
        mode: "grid",
        columns: Array.from({ length: columns }, () => "hug"),
        rows: Array.from({ length: Math.ceil(total / columns) }, () => "hug"),
        gap: "{space.250}",
        padding: flat,
      },
    },
    children: Array.from({ length: total }, (_, at) =>
      pictogramUnit(`Unit: ${at < count ? "Affected" : "Remaining"} ${String(at + 1)}`, shape, at < count, {
        row: Math.floor(at / columns),
        col: at % columns,
      }),
    ),
  }
}

export const pictogram = defineBlock({
  name: "pictogram",
  need: "prove",
  purpose: "Show a whole count and its remainder as equal units.",
  guidance:
    "Use one count per population. Give both groups the same denominator when comparing two populations. Use null for an unavailable count. Each mark represents one unit and the unfilled marks show the remainder.",
  layout: "grid",
  minimum: ({ groups }) => ({
    w: groups.length === 2 ? "{sizing.pictogram.minimum.paired.w}" : "{sizing.pictogram.minimum.w}",
    h: groups.length === 2 ? "{sizing.pictogram.minimum.paired.h}" : "{sizing.pictogram.minimum.h}",
  }),
  props: {
    title: text("Riverside patients missed follow-up nearly twice as often", titleMeaning),
    subtitle: text("Follow-up attendance, East Wharf clinics, spring 2025", subtitleMeaning),
    denominator: reference(rules.denominator, "a whole population count up to 100"),
    groups: series(
      [
        ["Riverside Clinic", [23]],
        ["Hilltop Clinic", [12]],
      ],
      { min: 1, max: 2 },
      "one or two [population, [affected count]] pairs, with a shared denominator. Use a bar for more groups",
    ),
    unit: filled("patients", "the population unit in plural, such as patients or households"),
    affected: filled("Missed follow-up", "what happened to the affected group"),
    remaining: filled("Attended follow-up", "what happened to the remaining group"),
    shape: choice(["circle", "square"], "circle"),
  },
  variants: [],
  advice,
  build: ({ title, subtitle, denominator, groups, unit, affected, remaining, shape }, kit) => {
    if (denominator === null || !Number.isInteger(denominator) || denominator < 2 || denominator > rules.denominator)
      throw new BlockPropertyError("denominator", `pictogram: give a whole denominator from 2 to 100. ${advice}`)
    const paired = groups.length === 2
    const keys = keysOf(groups.map(([name]) => name))
    const entries = [
      { part: "swatch" as const, words: affected, label: "Affected" },
      { part: "swatch" as const, words: remaining, label: "Remaining" },
    ]
    const legendKey = () => {
      const keys = keysOf(entries.map(({ words }) => words))
      return kit.part(
        "legend",
        {
          entries: entries.map((entry, at) => ({ ...entry, labelKey: `Series label: ${keys[at]!}` })),
          spacing: "series",
        },
        {
          sizing: { w: "fill", h: "hug" },
          children: keys.map((key, at) => pictogramUnit(`Swatch: ${key}`, shape, at === 0)),
        },
      )
    }
    const labelW = kit.number("{sizing.pictogram.caption}")
    const labelH = kit.number("{sizing.pictogram.minimum.h}")
    const anchors = groups.map(([, [count]]): LegendAnchor[] =>
      count == null
        ? []
        : [
            {
              place: {},
              w: labelW,
              h: labelH,
              part: "value-label",
              text: `**${String(count)} in ${String(denominator)}**  ${affected}`,
            },
            {
              place: {},
              w: labelW,
              h: labelH,
              part: "value-label",
              text: `**${String(denominator - count)}**  ${remaining}`,
            },
          ],
    )
    const names = anchors.map((group) =>
      group.length === 0 ? undefined : kit.legendNames(entries, [group], "square", legendKey),
    )
    const chartKey = names.find((each) => each?.key !== undefined)?.key
    const panels = groups.map(([name, values], at): LayoutFrame => {
      const [count] = values
      const key = keys[at]!
      if (
        count === undefined ||
        values.length !== 1 ||
        (count !== null && (!Number.isInteger(count) || count < 0 || count > denominator))
      )
        throw new BlockPropertyError(
          "groups",
          `pictogram: give ${name} one whole count within the denominator, or null. ${advice}`,
        )
      const caption: LayoutFrame = {
        type: "frame",
        name: `Caption: ${key}`,
        props: {
          sizing: { w: paired ? "fixed" : "fill", h: "hug" },
          box: { x: 0, y: 0, w: "{sizing.pictogram.caption}", h: 0, rotation: 0, flipH: false, flipV: false },
          layout: { mode: "column", gap: paired ? 0 : "{gap.related}", padding: flat, align: "top-left" },
        },
        children: [
          kit.part("label", { name: "Population", text: `**${name}**`, size: "caption" }),
          ...(count === null
            ? [kit.part("label", { name: "Unavailable", text: "Count unavailable", size: "caption" })]
            : names[at]?.key === undefined && chartKey === undefined
              ? (names[at]?.labels ?? [])
              : paired
                ? [
                    kit.part("value-label", {
                      side: "none",
                      name: "Frequency",
                      text: `**${String(count)} in ${String(denominator)}**`,
                    }),
                    kit.part("value-label", {
                      side: "none",
                      name: "Remaining",
                      text: `**${String(denominator - count)}**`,
                    }),
                  ]
                : [
                    kit.part("value-label", {
                      side: "none",
                      name: "Frequency",
                      text: `${String(count)} in ${String(denominator)}`,
                      size: "headline",
                    }),
                    kit.part("value-label", {
                      side: "none",
                      name: "Remaining",
                      text: `**${String(denominator - count)}**`,
                    }),
                  ]),
        ],
      }
      return {
        type: "frame",
        name: `Population: ${key}`,
        props: {
          sizing: { w: "fill", h: paired ? "hug" : "fill" },
          layout: {
            mode: paired ? "column" : "row",
            gap: paired ? "{space.100}" : "{space.700}",
            padding: flat,
            align: paired ? "top-left" : "center-left",
          },
        },
        children: count === null ? [caption] : [arrayOf(key, count, denominator, shape), caption],
      }
    })
    const markUnit = `Each mark represents one of the ${String(denominator)} ${unit}`
    const frame = chartFrame(
      "Pictogram",
      "{layout.region.body.w}",
      {
        title,
        subtitle: [subtitle, `per ${String(denominator)} ${unit}`].filter(Boolean).join(", "),
      },
      {
        type: "frame",
        name: "Populations",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "row", gap: "{gap.group}", padding: flat, align: paired ? "top-left" : "center-left" },
        },
        children: panels,
      },
      kit,
      markUnit,
      chartKey,
    )
    return {
      ...frame,
      props: { ...frame.props, layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" } },
    }
  },
})
