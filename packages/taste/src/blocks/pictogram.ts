import {
  BlockPropertyError,
  blockRules,
  choice,
  filled,
  keysOf,
  reference,
  series,
  text,
  counts,
} from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = blockRules({
  ...counts({ denominator: 100, columns: 10 }),
  oneWidth: 960,
  twoWidth: 1160,
  height: 600,
  pairedHeight: 680,
})
const flat = { t: 0, r: 0, b: 0, l: 0 }
const advice = "Use a whole count on a stated denominator, or use a bar or value label."

function arrayOf(kit: Kit, key: string, count: number, total: number, shape: "circle" | "square"): LayoutFrame {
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
      kit.part(
        "pictogram-unit",
        {
          name: `Unit: ${at < count ? "Affected" : "Remaining"} ${String(at + 1)}`,
          shape,
          emphasis: at < count ? "emphasised" : "muted",
        },
        { cell: { row: Math.floor(at / columns), col: at % columns } },
      ),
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
    w: groups.length === 2 ? rules.twoWidth : rules.oneWidth,
    h: groups.length === 2 ? rules.pairedHeight : rules.height,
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
            : paired
              ? [
                  kit.part("label", {
                    name: "Frequency",
                    text: `**${String(count)} in ${String(denominator)}**  ${affected}`,
                    size: "caption",
                  }),
                  kit.part("label", {
                    name: "Remaining",
                    text: `**${String(denominator - count)}**  ${remaining}`,
                    size: "caption",
                  }),
                ]
              : [
                  kit.part("big-number", {
                    name: "Frequency",
                    text: `${String(count)} in ${String(denominator)}`,
                    size: "small",
                  }),
                  kit.part("label", { name: "Affected", text: affected, size: "caption" }),
                  kit.part("label", {
                    name: "Remaining",
                    text: `**${String(denominator - count)}**  ${remaining}`,
                    size: "caption",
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
        children: count === null ? [caption] : [arrayOf(kit, key, count, denominator, shape), caption],
      }
    })
    const key: LayoutFrame | undefined = groups.every(([, values]) => values[0] === null)
      ? undefined
      : {
          type: "frame",
          name: "Mark key",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "center-left", wrap: true },
          },
          children: [
            ...(
              [
                { emphasis: "emphasised", label: affected },
                { emphasis: "muted", label: remaining },
              ] as const
            ).map(({ emphasis, label }): LayoutFrame => ({
              type: "frame",
              name: `Key: ${emphasis}`,
              props: {
                sizing: { w: "hug", h: "hug" },
                layout: { mode: "row", gap: "{gap.related}", padding: flat, align: "center-left" },
              },
              children: [
                kit.part("pictogram-unit", { name: `Key mark: ${emphasis}`, shape, emphasis }),
                kit.part("label", { name: "Meaning", text: label, size: "caption", fit: "hug" }),
              ],
            })),
            kit.part("label", {
              name: "Unit",
              text: `Each mark is 1 in ${String(denominator)} ${unit}`,
              size: "caption",
              emphasis: "muted",
              fit: "hug",
            }),
          ],
        }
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
      "",
      key,
    )
    return {
      ...frame,
      props: { ...frame.props, layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" } },
    }
  },
})
