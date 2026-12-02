import { BlockPropertyError, aspect, gridMost, keysOf, names, picture, series, text, counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ most: 7 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const sides = ["left", "right"] as const
const figures = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumSignificantDigits: fixedFacts.headToHeadSignificantDigits,
})

function barsOf(kit: Kit, name: string, key: string, row: number, values: readonly (number | null)[]): Child {
  const bandEdge = kit.number("{layout.region.headToHead.labelBandShare}")
  const labelEdge = kit.number("{layout.region.headToHead.labelEdge}")
  const barEnd = kit.number("{layout.region.headToHead.barEnd}")
  const ceiling = Math.max(...values.map((value) => value ?? 0)) || 1
  return {
    type: "frame",
    name: `Bars: ${key}`,
    props: {
      cell: { row, col: 0, colSpan: 1 + sides.length },
      box: { x: 0, y: 0, w: 0, h: "{sizing.headToHead.row}", rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fill", h: "fixed" },
      layout: {
        mode: "plot",
        x: { kind: "linear", min: -1, max: 1 },
        y: { kind: "band", count: 1, share: "{chart.barShare}", max: "{chart.rankBar}" },
        padding: flat,
      },
    },
    children: [
      kit.part(
        "label",
        { name: "Measure", text: name, size: "small", align: "center" },
        { plot: { x: [-labelEdge, labelEdge], y: 0 }, sizing: { w: "fill", h: "hug" } },
      ),
      ...sides.flatMap((side, at) => {
        const value = values[at] ?? null
        const left = side === "left"
        const sign = left ? -1 : 1
        const base = sign * bandEdge
        const end = base + sign * ((value ?? 0) / ceiling) * (barEnd - bandEdge)
        return [
          ...(value === null || value === 0
            ? []
            : [
                kit.part(
                  "bar",
                  { name: "Bar: " + side, tone: left ? "accent" : "pair" },
                  { plot: { x: [base, end], y: 0 } },
                ),
              ]),
          kit.part(
            "value-label",
            {
              name: "Value: " + side,
              text: value === null ? "No data" : figures.format(value),
              side,
              emphasis: value === null ? "muted" : "default",
            },
            { plot: { x: end, y: 0 } },
          ),
        ]
      }),
    ],
  }
}

export const headToHead = defineBlock({
  name: "head-to-head",
  need: "compare",
  purpose: "Compare two rivals on the same measures, with a shared scale within each pair.",
  guidance:
    "Keep one rival on each side. Give two to seven measures as [label, [left value, right value]]. Name the unit in the label and say whether higher or lower is better wherever you name a winner. Each row has its own scale. Use null for an unknown, and zero for a measured zero. Optional logos sit with the rival names. For a wider field use competitor grid, and for signed differences use variance chart.",
  layout: "grid",
  minimum: { w: "{sizing.headToHead.minimum.w}", h: "{sizing.headToHead.minimum.h}" },
  props: {
    title: text("Cedar delivers faster and has a higher renewal rate", titleMeaning),
    subtitle: text("UK parcel delivery, claims and contract renewals · Q2 2026", subtitleMeaning),
    rivals: names(
      ["Cedar Parcel", "Moorland Freight"],
      { min: 1, max: gridMost.columns },
      "rival names, left then right",
    ),
    leftLogo: picture(),
    rightLogo: picture(),
    leftLogoRatio: aspect(2),
    rightLogoRatio: aspect(2),
    rows: series(
      [
        ["On-time deliveries (%, higher)", [97, 91]],
        ["Transit days (lower)", [2.1, 3.4]],
        ["Renewals (%, higher)", [92, 81]],
        ["Claims per 1,000 parcels (lower)", [6, 6]],
      ],
      { min: 1, max: gridMost.rows },
      "measures as [label with unit, [left value, right value]], null where there is no data",
    ),
    focus: text("", 'a measure label to highlight, or "" for none'),
  },
  variants: [],
  build: ({ title, subtitle, rivals, leftLogo, rightLogo, leftLogoRatio, rightLogoRatio, rows, focus }, kit) => {
    const bandEdge = kit.number("{layout.region.headToHead.labelBandShare}")
    if (rivals.length !== sides.length)
      throw new BlockPropertyError("rivals", "Head to head compares two rivals. Use competitor grid for a wider field.")
    if (rows.length < 2 || rows.length > rules.most)
      throw new BlockPropertyError(
        "rows",
        "Give two to seven measures. Use bar for one measure or scorecard for a longer comparison.",
      )
    if (
      rows.some(([, values]) => values.length !== sides.length || values.some((value) => value !== null && value < 0))
    )
      throw new BlockPropertyError(
        "rows",
        "Give one nonnegative value per rival, or null if unknown. Use variance chart for signed differences.",
      )
    const heading = (name: string, key: string, logo: string, ratio: number, col: number): Child => ({
      type: "frame",
      name: `Rival: ${key}`,
      props: {
        cell: { row: 0, col },
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", gap: "{gap.related}", padding: flat, align: "center-center" },
      },
      children: [
        ...(logo === "" ? [] : [kit.part("logo", { name: "Logo", company: name, picture: logo, ratio, on: "slide" })]),
        kit.part("header", { name: "Name", text: name, size: "smaller", align: "center" }),
      ],
    })
    const rivalKeys = keysOf(rivals)
    const rowKeys = keysOf(rows.map(([name]) => name))
    const heads = [
      heading(rivals[0]!, rivalKeys[0]!, leftLogo, leftLogoRatio, 0),
      heading(rivals[1]!, rivalKeys[1]!, rightLogo, rightLogoRatio, 2),
    ]
    return {
      type: "frame",
      name: "Head to head",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.headToHead.w}",
          h: "{layout.region.headToHead.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
      },
      children: [
        chartHeader({ title, subtitle }, kit),
        {
          type: "frame",
          name: "Paired bars",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: [{ fr: 1 }, { fr: (bandEdge / (1 - bandEdge)) * sides.length }, { fr: 1 }],
              rows: ["hug", ...rows.map(() => "hug" as const)],
              gap: "{space.100}",
              padding: flat,
            },
          },
          children: [
            ...heads,
            ...rows.flatMap(([name, values], at): Child[] => {
              const row = at + 1
              const key = rowKeys[at]!
              return [
                ...(name === focus
                  ? [
                      kit.part(
                        "highlight",
                        { name: `Highlight: ${key}`, round: "all" },
                        { cell: { row, col: 0, colSpan: 1 + sides.length } },
                      ),
                    ]
                  : []),
                barsOf(kit, name, key, row, values),
              ]
            }),
          ],
        },
      ],
    }
  },
})
