import {
  BlockPropertyError,
  aspect,
  gridMost,
  keysOf,
  names,
  picture,
  series,
  text,
  counts,
} from "../../../block-props.js"
import { fixedFacts } from "../../../fixed-facts.js"
import { type Child, columnFrame, gridFrame, originBox, plotFrame, rowFrame } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"

const rules = counts({ most: 7 })
const sides = ["left", "right"] as const
const figures = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumSignificantDigits: fixedFacts.headToHeadSignificantDigits,
})

const isPercentage = (name: string) => name.includes("%")

function barsOf(
  kit: Kit,
  name: string,
  key: string,
  row: number,
  values: readonly (number | null)[],
  ceiling: number,
): Child {
  const bandEdge = kit.number("{layout.region.headToHead.labelBandShare}")
  const labelEdge = kit.number("{layout.region.headToHead.labelEdge}")
  const barEnd = kit.number("{layout.region.headToHead.barEnd}")
  return plotFrame(
    `Bars: ${key}`,
    {
      cell: { row, col: 0, colSpan: 1 + sides.length },
      box: originBox(0, "{sizing.headToHead.row}"),
      sizing: { w: "fill", h: "fixed" },
      x: { kind: "linear", min: -1, max: 1 },
      y: { kind: "band", count: 1, share: "{chart.barShare}", max: "{chart.rankBar}" },
    },
    [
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
  )
}

export const headToHead = defineBlock({
  name: "head-to-head",
  evidence: ["Alternatives with comparable criteria"],
  purpose: "Compare two rivals on the same measures, with a shared scale within each pair.",
  guidance:
    "Keep one rival on each side. Give two to seven measures as [label, [left value, right value]]. Name the unit in the label and say whether higher or lower is better wherever you name a winner. Rows labeled with % share a scale. Compare other measures within each row. Use null for an unknown, and zero for a measured zero. Optional logos sit with the rival names. For a wider field use competitor grid, and for signed differences use variance chart.",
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
    const heading = (name: string, key: string, logo: string, ratio: number, col: number): Child =>
      rowFrame(
        `Rival: ${key}`,
        { cell: { row: 0, col }, sizing: { w: "fill", h: "hug" }, gap: "{gap.related}", align: "center-center" },
        [
          ...(logo === ""
            ? []
            : [kit.part("logo", { name: "Logo", company: name, picture: logo, ratio, on: "slide" })]),
          kit.part("header", { name: "Name", text: name, size: "smaller", align: "center" }),
        ],
      )
    const rivalKeys = keysOf(rivals)
    const rowKeys = keysOf(rows.map(([name]) => name))
    const percentages = rows.filter(([name]) => isPercentage(name))
    const percentageCeiling = Math.max(
      fixedFacts.percentPerWhole,
      ...percentages.flatMap(([, values]) => values.map((value) => value ?? 0)),
    )
    const scaleNote =
      percentages.length === rows.length
        ? "All bars share a percentage scale."
        : percentages.length > 1
          ? "Percentage rows share a scale. Compare other bars within their row."
          : "Compare bar lengths within each row."
    const heads = [
      heading(rivals[0]!, rivalKeys[0]!, leftLogo, leftLogoRatio, 0),
      heading(rivals[1]!, rivalKeys[1]!, rightLogo, rightLogoRatio, 2),
    ]
    return columnFrame(
      "Head to head",
      {
        box: originBox("{layout.region.headToHead.w}", "{layout.region.headToHead.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.related}",
      },
      [
        chartHeader({ title, subtitle }, kit),
        gridFrame(
          "Paired bars",
          {
            sizing: { w: "fill", h: "hug" },
            columns: [{ fr: 1 }, { fr: (bandEdge / (1 - bandEdge)) * sides.length }, { fr: 1 }],
            rows: ["hug", ...rows.map(() => "hug" as const)],
            gap: "{space.100}",
          },
          [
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
                barsOf(
                  kit,
                  name,
                  key,
                  row,
                  values,
                  isPercentage(name) ? percentageCeiling : Math.max(...values.map((value) => value ?? 0)) || 1,
                ),
              ]
            }),
          ],
        ),
        kit.part("caption", { name: "Scale note", text: scaleNote }),
      ],
    )
  },
})
