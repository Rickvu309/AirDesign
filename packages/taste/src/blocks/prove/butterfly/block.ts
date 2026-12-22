import { advise, BlockPropertyError, names, type Series, series, text, keysOf, counts } from "../../../tree/index.js"
import { type Child, noPadding, originBox, plotFrame, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import {
  chartFrame,
  digitsOf,
  noteMeaning,
  shown,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { type RowStack, rowStack } from "../../../families/plots/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ fewest: 3, most: 20 })
const noData = "No data"
const sides = ["left", "right"] as const
type Side = (typeof sides)[number]

type Half = { readonly side: Side; readonly group: string; readonly key: string; readonly row: number }

const olderPlace = (frame: string, layer: string) => [["Plot", frame, layer]]

function halfOf(kit: Kit, { side, group, key, row }: Half, rows: RowStack, value: number | null, words: string) {
  const sign = side === "left" ? -1 : 1
  const half = `${side === "left" ? "Left" : "Right"}: ${key}`
  return [
    ...(value === null || value === 0
      ? []
      : [
          {
            ...kit.part(
              "bar",
              { name: `Bar: ${group}: ${key}`, orientation: "horizontal", tone: side === "left" ? "accent" : "pair" },
              {
                plot: {
                  x: side === "left" ? [-value, 0] : [0, value],
                  y: rows.across(row, kit.number("{chart.rankBar}")),
                },
              },
            ),
            was: olderPlace(half, "Bar"),
          },
        ]),
    {
      ...kit.part(
        "value-label",
        { name: `Value: ${group}: ${key}`, text: words, emphasis: value === null ? "muted" : "default", side },
        { plot: { x: sign * (value ?? 0), y: rows.at(row) } },
      ),
      was: olderPlace(half, "Value"),
    },
  ] satisfies readonly Child[]
}

function readRows(groups: readonly string[], given: readonly Series[]) {
  if (groups.length !== 2)
    throw new BlockPropertyError(
      "groups",
      "butterfly: a butterfly holds two groups, one per half. For more groups use small multiples, one panel per group, or the bar block with grouped bars.",
    )
  if (given.length < rules.fewest)
    advise(
      "rows",
      "block-count",
      `${String(given.length)} ${given.length === 1 ? "category is" : "categories are"} fewer than the ${String(rules.fewest)} a butterfly needs to show a shape. Use the bar block with two series, or state the values.`,
    )
  if (given.length > rules.most)
    advise(
      "rows",
      "block-count",
      `${String(given.length)} categories are more than the ${String(rules.most)} a butterfly reads well with. Merge them into wider equal bands, such as five-year ages, or keep the categories the message needs.`,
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
  evidence: ["Survey responses or category counts for two groups"],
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
    const nameWidth = kit.number("{layout.region.barNames.w}") - kit.number("{space.200}")
    const least = kit.number("{sizing.row}")
    const heights = [
      Math.max(least, ...groups.map((group) => kit.labelSize(group, "label").h)),
      ...shownRows.map(([name]) => Math.max(least, kit.labelSize(name, "caption", nameWidth).h)),
    ]
    const rows = rowStack(heights, 0)
    return chartFrame(
      "Butterfly",
      "{layout.region.body.w}",
      { title, subtitle, source, sourceBeforeNote: true },
      rowFrame("Plot", { sizing: { w: "fill", h: "hug" } }, [
        plotFrame(
          "Names",
          {
            box: originBox("{layout.region.barNames.w}", rows.height),
            sizing: { w: "fixed", h: "fixed" },
            x: { kind: "linear", min: 0, max: 1 },
            y: rows.y,
            padding: { ...noPadding, r: "{space.200}" },
          },
          shownRows.map(([name], at) => ({
            ...kit.part(
              "label",
              { name: `Name: ${keys[at]!}`, text: name, size: "caption", align: "right" },
              { sizing: { w: "fill", h: "hug" }, plot: { x: [0, 1], y: rows.at(at + 1) } },
            ),
            was: olderPlace(`Name: ${keys[at]!}`, "Name"),
          })),
        ),
        plotFrame(
          "Halves",
          {
            box: originBox(0, rows.height),
            sizing: { w: "fill", h: "fixed" },
            x: { kind: "linear", min: -ceiling, max: ceiling },
            y: rows.y,
          },
          [
            ...sides.map((side, at) => ({
              ...kit.part(
                "label",
                { name: `Group: ${groupKeys[at]!}`, text: groups[at]!, size: "small", side },
                {
                  plot: {
                    x: 0,
                    y: rows.across(0, heights[0]!)[0],
                    align: side === "left" ? "bottom-right" : "bottom-left",
                  },
                },
              ),
              was: olderPlace(`Group: ${groupKeys[at]!}`, "Group name"),
            })),
            ...shownRows.flatMap(([, pair], at) =>
              sides.flatMap((side, place) =>
                halfOf(
                  kit,
                  { side, group: groupKeys[place]!, key: keys[at]!, row: at + 1 },
                  rows,
                  pair[place] ?? null,
                  words(pair[place] ?? null),
                ),
              ),
            ),
            kit.part(
              "reference-line",
              { name: "Zero line", orientation: "vertical" },
              { plot: { x: 0, y: [0, rows.across(1, heights[1]!)[1]] } },
            ),
          ],
        ),
      ]),
      kit,
      note,
    )
  },
})
