import { BlockPropertyError, names, type Series, series, text, keysOf, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { chartFrame, digitsOf, noteMeaning, shown, subtitleMeaning, suffixMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceProperty } from "./source-line.js"

const rules = counts({ fewest: 3, most: 20 })
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const noData = "No data"
const sides = ["left", "right"] as const
type Side = (typeof sides)[number]

type Align = "bottom-right" | "bottom-left" | "center-right"

const gutters: readonly { readonly r?: "{space.200}"; readonly l?: "{space.200}" }[] = [
  { r: "{space.200}" },
  { r: "{space.200}" },
  { l: "{space.200}" },
]

const holder = (name: string, row: number, col: number, align: Align, children: readonly Child[]): Child => ({
  type: "frame",
  name,
  props: {
    cell: { row, col },
    sizing: { w: col === 0 ? "fixed" : "fill", h: "hug", minH: "{sizing.row}" },
    layout: { mode: "row", gap: 0, padding: { ...none, ...gutters[col] }, align },
    ...(col === 0
      ? { box: { x: 0, y: 0, w: "{layout.region.barNames.w}", h: 0, rotation: 0, flipH: false, flipV: false } }
      : {}),
  },
  children,
})

function halfOf(kit: Kit, side: Side, key: string, row: number, value: number | null, ceiling: number, words: string) {
  const sign = side === "left" ? -1 : 1
  return {
    type: "frame",
    name: `${side === "left" ? "Left" : "Right"}: ${key}`,
    props: {
      cell: { row, col: side === "left" ? 1 : 2 },
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "plot",
        x: side === "left" ? { kind: "linear", min: -ceiling, max: 0 } : { kind: "linear", min: 0, max: ceiling },
        y: { kind: "band", count: 1, share: 1, max: "{chart.rankBar}" },
        padding: none,
      },
    },
    children: [
      ...(value === null || value === 0
        ? []
        : [
            kit.part(
              "bar",
              { name: "Bar", orientation: "horizontal", tone: side === "left" ? "accent" : "pair" },
              { plot: { x: side === "left" ? [-value, 0] : [0, value], y: 0 } },
            ),
          ]),
      kit.part(
        "value-label",
        { name: "Value", text: words, emphasis: value === null ? "muted" : "default", side },
        { plot: { x: sign * (value ?? 0), y: 0 } },
      ),
    ],
  } satisfies Child
}

function readRows(groups: readonly string[], given: readonly Series[]) {
  if (groups.length !== 2)
    throw new BlockPropertyError(
      "groups",
      "butterfly: a butterfly holds two groups, one per half. For more groups use small multiples, one panel per group, or the bar block with grouped bars.",
    )
  if (given.length < rules.fewest)
    throw new BlockPropertyError(
      "rows",
      "butterfly: give at least three categories; four numbers do not need a butterfly. Use the bar block with two series, or state the values.",
    )
  if (given.length > rules.most)
    throw new BlockPropertyError(
      "rows",
      "butterfly: show at most twenty categories; merge them into wider equal bands, such as five-year ages, or keep the categories the message needs.",
    )
  const wrong = given.find(([, values]) => values.length !== 2)
  if (wrong !== undefined)
    throw new BlockPropertyError(
      "rows",
      `butterfly: give ${JSON.stringify(wrong[0])} two values, one for each group, null where there is no data`,
    )
  if (given.some(([, values]) => values.some((value) => value !== null && value < 0)))
    throw new BlockPropertyError(
      "rows",
      "butterfly: a butterfly draws two amounts that point away from zero. Signed values, or one value per category, go to a diverging bar.",
    )
  return given
}

export const butterfly = defineBlock({
  name: "butterfly",
  need: "prove",
  purpose: "Compare the shape of two groups across the same categories.",
  guidance:
    "Two groups, one per half, across one list of categories in their natural order, such as age bands of equal width; with no natural order, rank them by one group. Give each group's shares, not counts, when the groups differ in size, and amounts that make up each group, never rates. A missing value prints No data at the zero line. The gap in each category goes to a diverging bar.",
  layout: "grid",
  minimum: { w: "{sizing.butterfly.minimum.w}" },
  props: {
    title: text("Women on staff are younger: 54% are under 40, against 38% of men", titleMeaning),
    subtitle: text("Staff aged 20 to 64 by five-year age band, % of women and of men, 2026 headcount", subtitleMeaning),
    groups: names(["Women", "Men"], { min: 1, max: 8 }, "group names, the left half first"),
    rows: series(
      [
        ["20–24", [9, 6]],
        ["25–29", [14, 9]],
        ["30–34", [16, 11]],
        ["35–39", [15, 12]],
        ["40–44", [12, 14]],
        ["45–49", [10, 14]],
        ["50–54", [9, 13]],
        ["55–59", [9, 12]],
        ["60–64", [6, 9]],
      ],
      { min: 1, max: 64 },
    ),
    suffix: text("%", suffixMeaning),
    note: text("", noteMeaning),
    source: sourceProperty,
  },
  variants: [],
  advice: "Merge the categories into wider equal bands, or keep the ones the message needs.",
  build: ({ source, title, subtitle, groups, rows: given, suffix, note }, kit) => {
    const shownRows = readRows(groups, given)
    const values = shownRows.flatMap(([, pair]) => pair.flatMap((value) => (value === null ? [] : [value])))
    const digits = digitsOf(values)
    const ceiling = Math.max(1, ...values) / (1 - kit.number("{layout.region.butterfly.valueRoom}"))
    const keys = keysOf(
      shownRows.map(([name]) => name),
      (at) => `Category ${String(at + 1)}`,
      ["Groups"],
    )
    const groupKeys = keysOf(groups, (at) => `Group ${String(at + 1)}`)
    const words = (value: number | null) => (value === null ? noData : shown(value, digits, suffix))
    return chartFrame(
      "Butterfly",
      "{layout.region.stack.w}",
      { title, subtitle, source, sourceBeforeNote: true },
      {
        type: "frame",
        name: "Plot",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "grid",
            columns: ["hug", { fr: 1 }, { fr: 1 }],
            rows: [...shownRows, null].map(() => "hug" as const),
            gap: 0,
            padding: none,
          },
        },
        children: [
          holder("Groups", 0, 0, "bottom-right", []),
          ...sides.map((side, at) =>
            holder(`Group: ${groupKeys[at]!}`, 0, at + 1, side === "left" ? "bottom-right" : "bottom-left", [
              kit.part("label", {
                name: "Group name",
                text: groups[at]!,
                size: "small",
                align: side === "left" ? "right" : "left",
              }),
            ]),
          ),
          ...shownRows.flatMap(([name, pair], at) => {
            const key = keys[at]!
            return [
              holder(`Name: ${key}`, at + 1, 0, "center-right", [
                kit.part("label", { name: "Name", text: name, size: "caption", align: "right" }),
              ]),
              ...sides.map((side, place) =>
                halfOf(kit, side, key, at + 1, pair[place] ?? null, ceiling, words(pair[place] ?? null)),
              ),
            ]
          }),
          {
            type: "frame",
            name: "Zero",
            props: {
              cell: { row: 1, col: 2, rowSpan: shownRows.length },
              sizing: { w: "fill", h: "fill" },
              layout: { mode: "row", gap: 0, padding: none, align: "top-left" },
            },
            children: [kit.part("reference-line", { name: "Zero line", orientation: "vertical" })],
          },
        ],
      },
      kit,
      note,
    )
  },
})
