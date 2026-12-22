import { advise, BlockPropertyError, filled, list, reference, text, counts } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, gridFrame, originBox, rowFrame } from "../../../tree/index.js"
import { number } from "../../../tree/index.js"
import { digitsOf, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, none, ruledHeading, ruledRows, shared, stacked } from "../../../families/tables/index.js"

const rules = counts({ smallRows: 3, wideFrom: 7, fewest: 2, most: 7, listed: 20 })
const minimumHeights = [
  "{sizing.sensitivityTable.minimum.rows3.h}",
  "{sizing.sensitivityTable.minimum.rows4.h}",
  "{sizing.sensitivityTable.minimum.rows5.h}",
  "{sizing.sensitivityTable.minimum.rows6.h}",
  "{sizing.sensitivityTable.minimum.rows7.h}",
] as const
const advice =
  "Hold other assumptions fixed, split the scenarios across slides, or use a one-variable table for one changing assumption."
const assumption = number(0, "a numeric assumption")
const axisMeaning = `a list of two to seven numeric assumptions in strictly increasing order. ${advice}`
const ordered = (values: readonly number[]) =>
  values.length > 0 && values.every((value, at) => at === 0 || value > values[at - 1]!)
function assumptionNumbers(values: readonly number[]) {
  const digits = digitsOf(values)
  if (digits > fixedFacts.numberFormatMaxFractionDigits)
    throw new BlockPropertyError("outcomes", "Use units that let the assumptions fit as decimals.")
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export const sensitivityTable = defineBlock({
  name: "sensitivity-table",
  evidence: ["Costs, returns or outcomes under different assumptions"],
  purpose: "Compare one financial result across two assumptions.",
  guidance:
    "Name each assumption and its unit. Give increasing row and column values, plus one result per intersection in that order. Use null for an unavailable result. Name the result and unit in the subtitle. Supply the two numeric assumptions for the base case, or set both to null if there is no base case.",
  layout: "grid",
  minimum: ({ columnValues, rowValues }) => ({
    w: columnValues.length >= rules.wideFrom ? "{sizing.sensitivityTable.w}" : "{sizing.sensitivityTable.minimum.w}",
    h: minimumHeights[Math.min(minimumHeights.length - 1, Math.max(0, rowValues.length - rules.smallRows))]!,
  }),
  props: {
    title: text("Northwind’s base case is $39.20 a share, falling to $36.18 at an 8.5% discount rate", titleMeaning),
    subtitle: filled(
      "Equity value per share (US$) for Northwind Tools at the 2025 year-end valuation",
      subtitleMeaning,
    ),
    rowAssumption: filled("Discount rate, %", "the assumption down the rows, including its unit"),
    columnAssumption: filled("Perpetuity growth rate, %", "the assumption across the columns, including its unit"),
    rowValues: list(assumption, [7, 7.5, 8, 8.5, 9], rules.listed, axisMeaning),
    columnValues: list(assumption, [1, 1.5, 2, 2.5, 3], rules.listed, axisMeaning),
    outcomes: list(
      list(reference(null), [], rules.listed),
      [
        [40.12, 43.29, 47.09, 51.73, 57.54],
        [37.02, 39.66, 42.77, 46.5, 51.06],
        [34.36, 36.59, 39.2, 42.28, 45.97],
        [32.06, 33.97, 36.18, 38.76, 41.81],
        [30.04, 31.7, 33.59, 35.78, 38.33],
      ],
      rules.listed,
      `one row of numeric results in the same unit for each row assumption, with null for unavailable results. ${advice}`,
    ),
    baseRow: reference(8, "the row assumption that identifies the base case, or null"),
    baseColumn: reference(2, "the column assumption that identifies the base case, or null"),
  },
  variants: [],
  advice,
  build: (
    { title, subtitle, rowAssumption, columnAssumption, rowValues, columnValues, outcomes, baseRow, baseColumn },
    kit,
  ) => {
    if (!ordered(rowValues) || !ordered(columnValues))
      throw new BlockPropertyError(
        "outcomes",
        `Give distinct values in strictly increasing order on each axis. ${advice}`,
      )
    for (const [field, values] of [
      ["rowValues", rowValues],
      ["columnValues", columnValues],
    ] as const) {
      if (values.length < rules.fewest)
        advise(
          field,
          "block-count",
          `An axis reads best with ${String(rules.fewest)} to ${String(rules.most)} values, and this one has 1. Use a one-variable table for one changing assumption.`,
        )
      if (values.length > rules.most)
        advise(
          field,
          "block-count",
          `${String(values.length)} values are more than the ${String(rules.most)} an axis reads well with. Keep the values nearest the base case, or use wider steps.`,
        )
    }
    if (rowAssumption.trim() === columnAssumption.trim())
      throw new BlockPropertyError("rowAssumption", `Name two distinct assumptions. ${advice}`)
    if (outcomes.length !== rowValues.length || outcomes.some((row) => row.length !== columnValues.length))
      throw new BlockPropertyError("outcomes", "Give one result per intersection. Use null for an unavailable result.")
    const baseY = baseRow === null ? -1 : rowValues.indexOf(baseRow)
    const baseX = baseColumn === null ? -1 : columnValues.indexOf(baseColumn)
    if ((baseRow !== null || baseColumn !== null) && outcomes[baseY]?.[baseX] == null)
      throw new BlockPropertyError(
        "baseRow",
        "Identify an available base case with one value from each axis, or leave both null.",
      )

    const rowNumber = assumptionNumbers(rowValues)
    const columnNumber = assumptionNumbers(columnValues)
    const digits = Math.max(fixedFacts.currencyFractionDigits, digitsOf(outcomes.flat()))
    const resultNumber = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: Math.min(digits, fixedFacts.sensitivityDisplayFractionDigits),
    })
    const reading = (column: number, child: Child, header = false): LayoutFrame => ({
      type: "frame",
      name: `Reading: ${column}`,
      props: {
        cell: { row: 0, col: column },
        sizing: { w: "fill", h: "hug" },
        layout: {
          ...stacked,
          padding: {
            ...none,
            t: header ? 0 : "{space.075}",
            r: header && column === 0 ? 0 : "{space.100}",
            b: "{space.075}",
          },
        },
      },
      children: [child],
    })
    const header = [
      reading(0, kit.part("cell", { name: "Row assumption", text: rowAssumption, role: "head" }), true),
      ...columnValues.map((value, at) =>
        reading(
          at + 1,
          kit.part("cell", {
            name: `Column: ${value}`,
            text: columnNumber.format(value),
            role: "head",
            align: "end",
          }),
          true,
        ),
      ),
    ]
    const body = outcomes.map((values, row) => {
      const key = rowValues[row]!
      return [
        reading(
          0,
          kit.part("cell", { name: `Stub: ${key}`, text: rowNumber.format(key), weight: "bold", align: "end" }),
        ),
        ...values.map((value, col): Child => {
          const base = row === baseY && col === baseX
          const printed = reading(
            1,
            kit.part("value-label", {
              name: `Outcome: ${key} / ${columnValues[col]}`,
              text: value === null ? "n/a" : resultNumber.format(value),
              align: "right",
              treatment: "table",
              figures: "tabular",
              weight: base ? "bold" : "regular",
            }),
          )
          return gridFrame(
            `Scenario: ${key} / ${columnValues[col]}`,
            {
              cell: { row: 0, col: col + 1 },
              sizing: { w: "fill", h: "fill" },
              columns: [{ fr: 1 }],
              rows: ["hug"],
              padding: none,
            },
            [
              ...(base
                ? [
                    kit.part(
                      "highlight",
                      { name: "Base case outline", look: "ring", round: "none" },
                      { cell: { row: 0, col: 0 } },
                    ),
                  ]
                : []),
              { ...printed, props: { ...printed.props, cell: { row: 0, col: 0 } } },
            ],
          )
        }),
      ]
    })
    const stubShare = kit.number("{layout.region.sensitivityTable.stubShare}")
    const grid = gridOf(
      shared([
        "{layout.region.sensitivityTable.stubShare}",
        ...columnValues.map(() => (1 - stubShare) / columnValues.length),
      ]),
      0,
      (kind) => ({ ...none, b: kind === "head" ? "{space.075}" : 0 }),
    )
    return {
      type: "frame",
      name: "Sensitivity table",
      props: {
        box: originBox("{sizing.sensitivityTable.w}", "{sizing.sensitivityTable.minimum.h}"),
        sizing: { w: "fixed", h: "hug" },
        layout: { ...stacked, gap: "{space.050}" },
      },
      children: [
        ...(title === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "smaller" })]),
        kit.part("caption", { name: "Subtitle", text: subtitle }),
        {
          type: "frame",
          name: "Scenarios",
          props: { sizing: { w: "fill", h: "hug" }, layout: stacked },
          children: [
            {
              type: "frame",
              name: "Assumption headings",
              props: grid("head"),
              children: [
                ruledHeading(
                  kit,
                  "Column assumption group",
                  [
                    kit.part("label", {
                      name: "Column assumption",
                      text: columnAssumption,
                      size: "small",
                      align: "center",
                    }),
                  ],
                  {
                    cell: { row: 0, col: 1, colSpan: columnValues.length },
                    sizing: { w: "fill", h: "hug" },
                    layout: { ...stacked, padding: { ...none, t: "{space.050}", b: "{space.100}" } },
                  },
                ),
              ],
            },
            ...ruledRows(kit, {
              header,
              body,
              rowNames: rowValues.map((value) => `Assumption: ${value}`),
              total: false,
              grid,
            }),
          ],
        },
        rowFrame(
          "Scenario key",
          { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}", padding: none, align: "center-left", wrap: true },
          [
            ...(baseY === -1
              ? []
              : [
                  kit.part("label", { name: "Base case key", text: "Base case outlined", size: "caption", fit: "hug" }),
                ]),
            ...(outcomes.some((row) => row.includes(null))
              ? [
                  kit.part("label", {
                    name: "Unavailable key",
                    text: "n/a = unavailable",
                    size: "caption",
                    fit: "hug",
                    emphasis: "muted",
                  }),
                ]
              : []),
          ],
        ),
      ],
    }
  },
})
