import {
  advise,
  BlockPropertyError,
  type Emphasis,
  gridMost,
  keysOf,
  names,
  reference,
  type Series,
  series,
  text,
  counts,
} from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { rampFill } from "../../../tree/index.js"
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
import { sourceLine, sourceProperty } from "../../../families/charts/index.js"
import { heatScale } from "../../../families/plots/index.js"
import { none as flat, tableGrid } from "../../../families/tables/index.js"

const rules = counts({ fewest: 3, rows: 16, columns: 20 })
const looks = {
  large: { cell: "{sizing.heat.large.h}", names: "caption", total: "large" },
  regular: { cell: "{sizing.heat.h}", names: "caption", total: "regular" },
} as const
type Look = (typeof looks)[keyof typeof looks]
const unitWords = /^(?:%|pts?|pp|count|number|people|hours?|days?|minutes?|miles?|km|kg|tonnes?|[$£€¥][kmb]?n?)$/iu
const unitOf = (name: string) => {
  const said = /\(([^()]+)\)\s*$/u.exec(name)?.[1]?.trim() ?? /,([^,]+)$/u.exec(name)?.[1]?.trim()
  return said !== undefined && unitWords.test(said) ? said : undefined
}

function checked(columns: readonly string[], rows: readonly Series[], apart: string, note: string) {
  if (apart !== "" && !columns.includes(apart))
    throw new BlockPropertyError(
      "apart",
      `heat map: apart must be "" or one of ${columns.map((each) => JSON.stringify(each)).join(", ")}`,
    )
  const coloured = columns.filter((column) => column !== apart)
  const counted = (count: number, one: string) => `${String(count)} ${one}${count === 1 ? "" : "s"}`
  const sized = `${counted(rows.length, "row")} and ${counted(coloured.length, "column")}`
  if (rows.length < rules.fewest || coloured.length < rules.fewest)
    advise(
      rows.length < rules.fewest ? "rows" : "columns",
      "block-count",
      `${sized} make a thin heat map; it reads best with at least ${String(rules.fewest)} of each besides the apart column. A handful of values reads better as a table, or as a grouped bar chart when they must be compared exactly.`,
    )
  if (rows.length > rules.rows || coloured.length > rules.columns)
    advise(
      rows.length > rules.rows ? "rows" : "columns",
      "block-count",
      `${sized} are more than the ${String(rules.rows)} rows and ${String(rules.columns)} columns a heat map reads well with. Group the rest under named groups, split them across slides, or use small multiples.`,
    )
  const wrong = rows.find(([, values]) => values.length !== columns.length)
  if (wrong !== undefined)
    throw new BlockPropertyError(
      "rows",
      `heat map: give ${JSON.stringify(wrong[0])} one value per column, ${String(columns.length)} values`,
    )
  const units = [...new Set([...columns, ...rows.map(([name]) => name)].flatMap((name) => unitOf(name) ?? []))]
  if (units.length > 1)
    throw new BlockPropertyError(
      "columns",
      `heat map: the names give the units ${units.join(", ")}, and one colour cannot mean the same value in different units. Show them in a table with the values printed, or draw one heat map per measure`,
    )
  if (note === "" && rows.some(([, values]) => values.includes(null)))
    advise(
      "note",
      "block-form",
      "a cell has no value and is drawn off the scale, and nothing says why. Give the reason in note.",
    )
  const at = coloured.map((column) => columns.indexOf(column))
  const values = rows.flatMap(([, given]) => at.flatMap((k) => (given[k] === null ? [] : [given[k]!])))
  if (values.length === 0) throw new BlockPropertyError("rows", "heat map: give at least one value to colour")
  return { coloured, at, values }
}

const named = (words: string, lit: boolean, faded: boolean) => ({
  text: lit ? `**${words}**` : words,
  emphasis: faded ? ("muted" as const) : ("default" as const),
})

function header(kit: Kit, key: string, col: number, words: ReturnType<typeof named>, apart: boolean, look: Look) {
  return columnFrame(
    `Column: ${key}`,
    {
      cell: { row: 0, col },
      sizing: { w: "fill", h: "fill" },
      padding: apart ? { ...flat, l: "{gap.group}" } : { ...flat, l: "{space.050}", r: "{space.050}" },
      align: "bottom-center",
    },
    [kit.part("label", { name: `Name: ${key}`, size: look.names, align: "center", ...words })],
  ) satisfies LayoutFrame
}

export const heatMap = defineBlock({
  name: "heat-map",
  evidence: ["A distribution, crossed categories or cohort retention"],
  purpose: "Show a pattern across two sets of categories by colour.",
  guidance:
    "Give 3 to 16 rows and 3 to 20 columns of one measure in one unit, values printed in the cells. Keep a natural order such as time or age bands; otherwise sort rows and columns by value. Name a total or latest-value column in apart to set it apart, uncoloured. Give a midpoint, such as 0, 50 or a target, only when the colours should run two ways from it, and say what it means in the subtitle. Name the rows or columns the title is about in focus to fade the rest. Explain a null value in note. Exact comparisons of a few values go to a table or bar block.",
  layout: "grid",
  minimum: { w: "{sizing.heatMap.minimum.w}" },
  props: {
    title: text("Flu vaccine uptake rises with age in every region", titleMeaning),
    subtitle: text("Adults in England vaccinated against flu, by age and region, winter 2025-26, %", subtitleMeaning),
    columns: names(
      ["South West", "South East", "East", "Midlands", "North", "London", "Overall"],
      { min: 1, max: gridMost.columns - 1 },
      "column names in a natural order, such as months, or sorted by value",
    ),
    rows: {
      ...series(
        [
          ["18 to 34", [16, 15, 14, 13, 12, 9, 13]],
          ["35 to 49", [24, 23, 22, 20, 19, 15, 20]],
          ["50 to 64", [46, 44, 43, 40, 39, 31, 40]],
          ["65 to 74", [72, 70, 69, 66, 65, 55, 66]],
          ["75 and over", [83, 82, 81, 79, 78, 70, 79]],
        ],
        { min: 1, max: gridMost.rows },
      ),
      type: "a list of [name, values] rows with different names, one number per column in the columns' order, null where there is no value. Words without an order, such as yes, no and partly, are status marks: use the scorecard block",
    },
    apart: text("Overall", 'text naming a total or latest-value column drawn last, uncoloured and set apart, or ""'),
    midpoint: reference(
      null,
      "a number the colours run two ways from, such as 0, 50 or a target, or null for one scale from low to high",
    ),
    focus: names(
      [],
      { min: 0, max: gridMost.rows + gridMost.columns },
      "row or column names to keep in colour while the rest fade",
    ),
    suffix: text("%", suffixMeaning),
    note: text("", noteMeaning),
    source: sourceProperty,
  },
  variants: [],
  forms: ["large", "regular"],
  build: ({ title, subtitle, columns, rows, apart, midpoint, focus, suffix, note, source }, kit, form) => {
    const { coloured, at, values } = checked(columns, rows, apart, note)
    const look = looks[form]
    const rowNames = rows.map(([name]) => name)
    const stray = focus.find((name) => !rowNames.includes(name) && !columns.includes(name))
    if (stray !== undefined)
      throw new BlockPropertyError(
        "focus",
        `heat map: focus must name rows or columns; ${JSON.stringify(stray)} is neither`,
      )
    const lit = new Set(focus)
    const faded = (...names: readonly string[]) => lit.size > 0 && !names.some((name) => lit.has(name))
    const digits = digitsOf(rows.flatMap(([, given]) => given))
    const { ramp, stepOf, ranges } = heatScale(values, midpoint, digits)
    const bare = (value: number) => `${midpoint === 0 && value > 0 ? "+" : ""}${shown(value, digits, "")}`
    const printed = (value: number) => `${bare(value)}${suffix}`
    const range = ([low, high]: readonly [number, number]) =>
      low === high
        ? printed(low)
        : `${bare(low)}${low < 0 || high < 0 || midpoint === 0 ? " to " : "–"}${printed(high)}`
    const rowKeys = keysOf(rowNames)
    const columnKeys = keysOf(columns)
    const apartAt = columns.indexOf(apart)
    const last = coloured.length + 1
    const grid = tableGrid({
      name: "Grid",
      columns: ["hug", ...coloured.map(() => ({ fr: 1 })), ...(apart === "" ? [] : ["hug" as const])],
      rows: ["hug", ...rows.map(() => "hug" as const)],
      gap: "{space.050}",
      cells: (row): readonly Child[] => {
        if (row === 0)
          return [
            ...coloured.map((column, k) =>
              header(kit, columnKeys[at[k]!]!, k + 1, named(column, lit.has(column), faded(column)), false, look),
            ),
            ...(apartAt === -1
              ? []
              : [header(kit, columnKeys[apartAt]!, last, named(apart, false, false), true, look)]),
          ]
        const r = row - 1
        const [name, given] = rows[r]!
        const key = rowKeys[r]!
        const cells = coloured.map((column, k) => {
          const value = given[at[k]!]!
          const emphasis: Emphasis = faded(name, column) ? "muted" : "default"
          return kit.part(
            "heat-cell",
            {
              name: `Cell: ${key} / ${columnKeys[at[k]!]!}`,
              value: value === null ? "" : printed(value),
              fill: value === null ? "missing" : rampFill(ramp, stepOf(value)),
              size: form,
              emphasis,
            },
            { cell: { row, col: k + 1 }, sizing: { w: "fill", h: "fill", minH: look.cell } },
          )
        })
        const total = apartAt === -1 ? undefined : given[apartAt]
        return [
          rowFrame(
            `Row: ${key}`,
            {
              cell: { row, col: 0 },
              box: originBox("{layout.region.barNames.w}", 0),
              sizing: { w: "fixed", h: "fill" },
              padding: { ...flat, r: "{space.150}" },
              align: "center-left",
            },
            [kit.part("label", { name: `Name: ${key}`, size: look.names, ...named(name, lit.has(name), faded(name)) })],
          ),
          ...cells,
          ...(apartAt === -1
            ? []
            : [
                rowFrame(
                  `Apart: ${key}`,
                  {
                    cell: { row, col: last },
                    sizing: { w: "fill", h: "fill" },
                    padding: { ...flat, l: "{gap.group}" },
                    align: "center-center",
                  },
                  [
                    kit.part(
                      "value-label",
                      {
                        name: `Value: ${key}`,
                        text: total === null || total === undefined ? "n/a" : printed(total),
                        side: "none",
                        size: look.total,
                        emphasis: faded(name) ? "muted" : "emphasised",
                      },
                      { sizing: { w: "hug", h: "hug" } },
                    ),
                  ],
                ) satisfies LayoutFrame,
              ]),
        ]
      },
    })
    const frame = chartFrame(
      "Heat map",
      "{layout.region.body.w}",
      { title, subtitle },
      grid,
      kit,
      note,
      rowFrame("Key", { sizing: { w: "fill", h: "hug" }, padding: flat }, [
        kit.part("color-scale", { ramp, labels: "steps", ranges: ranges.map(range) }),
      ]),
    )
    return {
      ...frame,
      props: { ...frame.props, sizing: { w: "fixed", h: "hug" } },
      children: [...frame.children, ...sourceLine(kit, source)],
    }
  },
  advice: "Keep the rows the title is about, group the rest under named headings, or split the grid across slides.",
})
