import {
  BlockPropertyError,
  blockRules,
  type Emphasis,
  gridMost,
  keysOf,
  names,
  reference,
  type Series,
  series,
  text,
  counts,
} from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { rampFill } from "../ramps.js"
import { chartFrame, digitsOf, noteMeaning, shown, subtitleMeaning, suffixMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { heatScale } from "./heat-scale.js"

const rules = counts({ fewest: 3, rows: 16, columns: 20 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const looks = {
  large: { cell: "{sizing.heat.large.h}", names: "caption", total: "large" },
  regular: { cell: "{sizing.heat.h}", names: "caption", total: "regular" },
} as const
type Look = (typeof looks)[keyof typeof looks]
const unitWords = /^(?:%|pts?|pp|count|number|people|hours?|days?|minutes?|miles?|km|kg|tonnes?|[$£€¥][kmb]?n?)$/iu
const unitOf = (name: string) => {
  const said = /\(([^()]+)\)\s*$/u.exec(name)?.[1]?.trim() ?? /,\s*([^,]+)$/u.exec(name)?.[1]?.trim()
  return said !== undefined && unitWords.test(said) ? said : undefined
}

function checked(columns: readonly string[], rows: readonly Series[], apart: string, note: string) {
  if (apart !== "" && !columns.includes(apart))
    throw new BlockPropertyError(
      "apart",
      `heat map: apart must be "" or one of ${columns.map((each) => JSON.stringify(each)).join(", ")}`,
    )
  const coloured = columns.filter((column) => column !== apart)
  if (rows.length < rules.fewest || coloured.length < rules.fewest)
    throw new BlockPropertyError(
      rows.length < rules.fewest ? "rows" : "columns",
      `heat map: give at least ${String(rules.fewest)} rows and ${String(rules.fewest)} columns besides the apart column. A handful of values reads better as a table, or as a grouped bar chart when they must be compared exactly`,
    )
  if (rows.length > rules.rows || coloured.length > rules.columns)
    throw new BlockPropertyError(
      rows.length > rules.rows ? "rows" : "columns",
      `heat map: give at most ${String(rules.rows)} rows and ${String(rules.columns)} columns. Group the rest under named groups, split them across slides, or use small multiples`,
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
    throw new BlockPropertyError(
      "note",
      "heat map: say in note why a cell has no value; it is drawn off the scale with a dash",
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
  return {
    type: "frame",
    name: `Column: ${key}`,
    props: {
      cell: { row: 0, col },
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "column",
        gap: 0,
        padding: apart ? { ...flat, l: "{gap.group}" } : { ...flat, l: "{space.050}", r: "{space.050}" },
        align: "bottom-center",
      },
    },
    children: [kit.part("label", { name: `Name: ${key}`, size: look.names, align: "center", ...words })],
  } satisfies LayoutFrame
}

export const heatMap = defineBlock({
  name: "heat-map",
  need: "prove",
  purpose: "Show a pattern across two sets of categories by colour.",
  guidance:
    "Give 3 to 16 rows and 3 to 20 columns of one measure in one unit, values printed in the cells. Keep a natural order such as time or age bands; otherwise sort rows and columns by value. Name a total or latest-value column in apart to set it apart, uncoloured. Give a midpoint, such as 0, 50 or a target, only when the colours should run two ways from it, and say what it means in the subtitle. Name the rows or columns the title is about in focus to fade the rest. A null value needs a note. Exact comparisons of a few values go to a table or bar block.",
  layout: "grid",
  minimum: blockRules({ w: 1200 }),
  props: {
    title: text("Flu vaccine uptake rises with age in every region", titleMeaning),
    subtitle: text("Adults in England vaccinated against flu, by age and region, winter 2025-26, %", subtitleMeaning),
    columns: names(
      ["South West", "South East", "East", "Midlands", "North", "London", "Overall"],
      { min: 1, max: gridMost.columns },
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
    source: text(
      "GP practice vaccination records, October 2025 to March 2026",
      'text naming the dataset, publication or survey behind the values, written after "Source:", or "" for none',
    ),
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
    const children: Child[] = [
      ...coloured.map((column, k) =>
        header(kit, columnKeys[at[k]!]!, k + 1, named(column, lit.has(column), faded(column)), false, look),
      ),
      ...(apartAt === -1 ? [] : [header(kit, columnKeys[apartAt]!, last, named(apart, false, false), true, look)]),
      ...rows.flatMap(([name, given], r): readonly Child[] => {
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
            { cell: { row: r + 1, col: k + 1 }, sizing: { w: "fill", h: "fill", minH: look.cell } },
          )
        })
        const total = apartAt === -1 ? undefined : given[apartAt]
        return [
          {
            type: "frame",
            name: `Row: ${key}`,
            props: {
              cell: { row: r + 1, col: 0 },
              box: { x: 0, y: 0, w: "{layout.region.barNames.w}", h: 0, rotation: 0, flipH: false, flipV: false },
              sizing: { w: "fixed", h: "fill" },
              layout: { mode: "row", gap: 0, padding: { ...flat, r: "{space.150}" }, align: "center-left" },
            },
            children: [
              kit.part("label", { name: `Name: ${key}`, size: look.names, ...named(name, lit.has(name), faded(name)) }),
            ],
          },
          ...cells,
          ...(apartAt === -1
            ? []
            : [
                {
                  type: "frame",
                  name: `Apart: ${key}`,
                  props: {
                    cell: { row: r + 1, col: last },
                    sizing: { w: "fill", h: "fill" },
                    layout: { mode: "row", gap: 0, padding: { ...flat, l: "{gap.group}" }, align: "center-center" },
                  },
                  children: [
                    kit.part(
                      "value-label",
                      {
                        name: `Value: ${key}`,
                        text: total === null || total === undefined ? "—" : printed(total),
                        side: "none",
                        size: look.total,
                        emphasis: faded(name) ? "muted" : "emphasised",
                      },
                      { sizing: { w: "hug", h: "hug" } },
                    ),
                  ],
                } satisfies LayoutFrame,
              ]),
        ]
      }),
    ]
    const frame = chartFrame(
      "Heat map",
      "{layout.region.body.w}",
      { title, subtitle },
      {
        type: "frame",
        name: "Grid",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "grid",
            columns: ["hug", ...coloured.map(() => ({ fr: 1 })), ...(apart === "" ? [] : ["hug" as const])],
            rows: ["hug", ...rows.map(() => "hug" as const)],
            gap: "{space.050}",
            padding: flat,
          },
        },
        children,
      },
      kit,
      note,
      {
        type: "frame",
        name: "Key",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "row", gap: 0, padding: flat, align: "top-left" },
        },
        children: [kit.part("color-scale", { ramp, labels: "steps", ranges: ranges.map(range) })],
      },
    )
    const cited = source.trim().replace(/^source:\s*/iu, "")
    return {
      ...frame,
      props: { ...frame.props, sizing: { w: "fixed", h: "hug" } },
      children: [
        ...frame.children,
        ...(cited === ""
          ? []
          : [
              kit.part(
                "label",
                { name: "Source", text: `Source: ${cited}`, size: "caption", emphasis: "muted" },
                { sizing: { w: "fill", h: "hug" } },
              ),
            ]),
      ],
    }
  },
  advice: "Keep the rows the title is about, group the rest under named headings, or split the grid across slides.",
})
