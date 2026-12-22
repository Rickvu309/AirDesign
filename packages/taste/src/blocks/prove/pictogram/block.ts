import type { LegendAnchor } from "../../../parts/index.js"
import {
  advise,
  BlockPropertyError,
  choice,
  filled,
  keysOf,
  reference,
  series,
  text,
  counts,
} from "../../../tree/index.js"
import {
  drawBlock,
  type LayoutFrame,
  type Place,
  columnFrame,
  gridFrame,
  noPadding,
  originBox,
  rowFrame,
} from "../../../tree/index.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ denominator: 100, denominatorListed: 240, columns: 10, groups: 2, groupsListed: 6 })
const advice = "Use a whole count on a stated denominator, or use a bar or value label."

type Shape = "circle" | "square"

function pictogramUnit(name: string, shape: Shape, filled: boolean, cell?: Place["cell"]) {
  const size = "{part.pictogram-unit.size}"
  return drawBlock({
    type: "shape",
    name,
    props: {
      box: originBox(size, size),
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
  const columns = Math.min(total, Math.max(rules.columns, Math.ceil(total / rules.columns)))
  return gridFrame(
    `Array: ${key}`,
    {
      sizing: { w: "hug", h: "hug" },
      columns: Array.from({ length: columns }, () => "hug"),
      rows: Array.from({ length: Math.ceil(total / columns) }, () => "hug"),
      gap: "{space.250}",
    },
    Array.from({ length: total }, (_, at) =>
      pictogramUnit(`Unit: ${at < count ? "Affected" : "Remaining"} ${String(at + 1)}`, shape, at < count, {
        row: Math.floor(at / columns),
        col: at % columns,
      }),
    ),
  )
}

export const pictogram = defineBlock({
  name: "pictogram",
  evidence: ["A share or count out of a whole", "One total divided into categories or units"],
  purpose: "Show a whole count and its remainder as equal units.",
  guidance:
    "Use one count per population. Give both groups the same denominator when comparing two populations. Use null for an unavailable count. Each mark represents one unit and the unfilled marks show the remainder.",
  layout: "grid",
  minimum: ({ groups }, _form, kit) => ({
    w:
      groups.length > rules.groups
        ? groups.length * kit.number("{sizing.pictogram.caption}") + (groups.length - 1) * kit.number("{gap.group}")
        : groups.length === rules.groups
          ? "{sizing.pictogram.minimum.paired.w}"
          : "{sizing.pictogram.minimum.w}",
    h: groups.length >= rules.groups ? "{sizing.pictogram.minimum.paired.h}" : "{sizing.pictogram.minimum.h}",
  }),
  props: {
    title: text("Riverside patients missed follow-up nearly twice as often", titleMeaning),
    subtitle: text("Follow-up attendance, East Wharf clinics, spring 2025", subtitleMeaning),
    denominator: reference(
      rules.denominator,
      `a whole population count, up to ${String(rules.denominator)} reading best`,
    ),
    groups: series(
      [
        ["Riverside Clinic", [23]],
        ["Hilltop Clinic", [12]],
      ],
      { min: 1, max: rules.groupsListed },
      "[population, [affected count]] pairs with a shared denominator, one or two reading best. Use a bar for more groups",
    ),
    unit: filled("patients", "the population unit in plural, such as patients or households"),
    affected: filled("Missed follow-up", "what happened to the affected group"),
    remaining: filled("Attended follow-up", "what happened to the remaining group"),
    shape: choice(["circle", "square"], "circle"),
  },
  variants: [],
  advice,
  build: ({ title, subtitle, denominator, groups, unit, affected, remaining, shape }, kit) => {
    if (
      denominator === null ||
      !Number.isInteger(denominator) ||
      denominator < 2 ||
      denominator > rules.denominatorListed
    )
      throw new BlockPropertyError(
        "denominator",
        `pictogram: give a whole denominator from 2 to ${String(rules.denominatorListed)}. ${advice}`,
      )
    if (denominator > rules.denominator)
      advise(
        "denominator",
        "block-count",
        `${String(denominator)} marks are more than the ${String(rules.denominator)} a reader can count at a glance. Restate the count per ${String(rules.denominator)}, or use a bar or value label.`,
      )
    if (groups.length > rules.groups)
      advise(
        "groups",
        "block-count",
        `${String(groups.length)} populations are more than the ${String(rules.groups)} that read well as marks. Compare them in a bar block.`,
      )
    const paired = groups.length >= rules.groups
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
      const caption: LayoutFrame = columnFrame(
        `Caption: ${key}`,
        {
          sizing: { w: paired ? "fixed" : "fill", h: "hug" },
          box: originBox("{sizing.pictogram.caption}", 0),
          gap: paired ? 0 : "{gap.related}",
        },
        [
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
      )
      return {
        type: "frame",
        name: `Population: ${key}`,
        props: {
          sizing: { w: "fill", h: paired ? "hug" : "fill" },
          layout: {
            mode: paired ? "column" : "row",
            gap: paired ? "{space.100}" : "{space.700}",
            padding: noPadding,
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
      rowFrame(
        "Populations",
        { sizing: { w: "fill", h: "fill" }, gap: "{gap.group}", align: paired ? "top-left" : "center-left" },
        panels,
      ),
      kit,
      markUnit,
      chartKey,
    )
    return {
      ...frame,
      props: {
        ...frame.props,
        layout: { mode: "column", gap: "{gap.related}", padding: noPadding, align: "top-left" },
      },
    }
  },
})
