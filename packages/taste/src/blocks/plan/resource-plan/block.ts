import {
  advise,
  BlockPropertyError,
  choice,
  filled,
  keysOf,
  list,
  names,
  reference,
  series,
  text,
  counts,
} from "../../../tree/index.js"
import { type Child, columnFrame, originBox, plotFrame } from "../../../tree/index.js"
import { digitsOf, shown } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, none, ruledHeading, ruledRows } from "../../../families/tables/index.js"

const rules = counts({ periods: 6, categories: 8, compactAfter: 5, mostPeriods: 12, mostCategories: 16 })
const advice = "Split the plan along dates, or roll up categories with the same unit."
const over = "↑"
const sum = (values: readonly (number | null)[]): number | null =>
  values.some((value) => value === null) ? null : values.reduce<number>((total, value) => total + (value ?? 0), 0)

export const resourcePlan = defineBlock({
  name: "resource-plan",
  evidence: ["Exact figures, budgets or capacity by period", "Staffing demand and capacity by period"],
  purpose: "Show resource demand and capacity by period.",
  guidance:
    "Name up to six consecutive periods with unambiguous dates. Give two to eight resource rows, each with one nonnegative allocation per period in the named unit (null for unknown). Use one table per unit so the allocations can be totalled. Give capacity in the same unit and period order, null where unknown, or omit the capacity row with an empty list. Set bars to show for a proportional view of known totals.",
  layout: "grid",
  minimum: { w: "{sizing.resourcePlan.minimum.w}", h: "{sizing.resourcePlan.minimum.h}" },
  props: {
    title: text("June needs 24 more staff hours"),
    unit: filled("staff hours"),
    periods: names(
      ["Apr ’27", "May ’27", "Jun ’27", "Jul ’27"],
      { min: 1, max: rules.mostPeriods },
      `different consecutive dates. ${advice}`,
    ),
    rows: series(
      [
        ["Site surveys", [48, 72, 56, 16]],
        ["Installation", [16, 48, 112, 72]],
        ["Training", [0, 16, 48, null]],
      ],
      { min: 1, max: rules.mostCategories },
      `two to eight [name, allocations] rows, with one allocation per period or null when unknown. ${advice}`,
    ),
    capacity: list(
      reference(null),
      [160, 176, 192, 144],
      rules.mostPeriods,
      `one capacity value or null per period, or an empty list. ${advice}`,
    ),
    bars: choice(["show", "hide"], "hide"),
  },
  variants: [],
  advice,
  build: ({ title, unit, periods, rows, capacity, bars }, kit) => {
    if (periods.length > rules.periods)
      advise(
        "periods",
        "block-count",
        `${String(periods.length)} periods are more than the ${String(rules.periods)} a resource plan reads well with. ${advice}`,
      )
    if (rows.length > rules.categories)
      advise(
        "rows",
        "block-count",
        `${String(rows.length)} resource rows are more than the ${String(rules.categories)} a resource plan reads well with. ${advice}`,
      )
    const invalid = rows.find(
      ([, values]) => values.length !== periods.length || values.some((value) => value !== null && value < 0),
    )
    if (invalid !== undefined)
      throw new BlockPropertyError(
        "rows",
        `resource-plan: give ${invalid[0]} one allocation per period, nonnegative or null. ${advice}`,
      )
    if (
      (capacity.length > 0 && capacity.length !== periods.length) ||
      capacity.some((value) => value !== null && value < 0)
    )
      throw new BlockPropertyError(
        "capacity",
        `resource-plan: give one nonnegative capacity or null per period, or an empty list. ${advice}`,
      )
    const totals = periods.map((_, col) => sum(rows.map(([, values]) => values[col] ?? null)))
    if (totals.some((value) => value !== null && !Number.isFinite(value)))
      throw new BlockPropertyError(
        "rows",
        "resource-plan: a period total is too large. Use a larger unit, such as thousands of hours.",
      )
    const digits = digitsOf([...rows.flatMap(([, values]) => values), ...capacity])
    const decimal = (value: number) => {
      const words = shown(value, digits, "")
      return value !== 0 && Number(words) === 0 ? String(value) : words
    }
    const peaks = totals.map((total, col) => {
      const available = capacity[col]
      return total !== null && available != null && Number(decimal(total)) > Number(decimal(available))
    })
    const notes = [
      ...(totals.includes(null) || capacity.includes(null) ? ["A total over an empty allocation is left empty."] : []),
      ...(peaks.some(Boolean) ? [`${over} = over capacity.`] : []),
    ]
    const print = (value: number | null) => (value === null ? "" : decimal(value))
    const rowsKeys = keysOf(rows.map(([name]) => name))
    const dates = keysOf(periods)
    const role = rows.length > rules.compactAfter ? "compact" : "body"
    const grid = gridOf(
      [
        { fr: "{layout.region.resourcePlan.nameShare}" },
        ...periods.map(() => ({ fr: "{layout.region.resourcePlan.periodShare}" }) as const),
      ],
      "{space.200}",
      (kind) => ({
        ...none,
        t: kind === "head" ? 0 : "{space.050}",
        b: "{space.050}",
      }),
    )
    const valuesOf = (values: readonly (number | null)[], total = false) =>
      values.map((value, col) =>
        kit.part("value-label", {
          name: `Value: ${dates[col]}`,
          text: `${total && peaks[col] ? `${over}\u00a0` : ""}${print(value)}`,
          align: "right",
          table: role,
          weight: total ? "bold" : "regular",
          emphasis: total && peaks[col] ? "emphasised" : "default",
        }),
      )
    const named = (label: string, bold = false) =>
      kit.part("cell", {
        name: "Name",
        text: label,
        role,
        weight: bold ? "bold" : "regular",
      })
    const max = Math.max(0, ...totals.map((total) => total ?? 0))
    const barStrip = (col: number, value: number): Child =>
      plotFrame(
        `Demand plot: ${dates[col]}`,
        {
          cell: { row: 0, col: col + 1 },
          box: originBox(0, "{sizing.resourcePlan.bar}"),
          sizing: { w: "fill", h: "fixed" },
          x: { kind: "linear", min: 0, max },
          y: { kind: "band", count: 1, share: 1 },
          padding: none,
        },
        [
          kit.part(
            "bar",
            { name: `Demand: ${dates[col]}`, tone: peaks[col] ? "accent" : "total" },
            { plot: { x: [0, value], y: 0 } },
          ),
        ],
      )
    return columnFrame(
      "Resource plan",
      {
        box: originBox("{sizing.resourcePlan.w}", "{sizing.resourcePlan.minimum.h}"),
        sizing: { w: "fixed", h: "hug" },
        padding: none,
      },
      [
        ...(title.trim() === "" ? [] : [kit.part("label", { name: "Title", text: `**${title}**`, size: "regular" })]),
        ...ruledRows(kit, {
          header: [
            kit.part("cell", { name: "Unit", text: `Resource (${unit})`, role: "head" }),
            ...periods.map((period, col) =>
              kit.part("cell", { name: `Period: ${dates[col]}`, text: period, role: "head", align: "end" }),
            ),
          ],
          body: [
            ...rows.map(([label, values]) => [named(label), ...valuesOf(values)]),
            [named("Total demand", true), ...valuesOf(totals, true)],
          ],
          rowNames: [...rowsKeys.map((key) => `Category: ${key}`), "Total"],
          total: true,
          grid,
        }),
        ...(capacity.length === 0
          ? []
          : [ruledHeading(kit, "Capacity", [named("Capacity"), ...valuesOf(capacity)], grid("body"), "top")]),
        ...(bars === "show" && max > 0
          ? [
              {
                type: "frame",
                name: "Demand bars",
                props: grid("last"),
                children: totals.flatMap((value, col) => (value === null || value === 0 ? [] : [barStrip(col, value)])),
              } satisfies Child,
            ]
          : []),
        ...(notes.length > 0
          ? [
              columnFrame("Notes", { sizing: { w: "fill", h: "hug" }, padding: { ...none, t: "{space.200}" } }, [
                kit.part("label", {
                  name: "Table notes",
                  text: notes.join(" "),
                  size: "caption",
                  emphasis: "muted",
                }),
              ]) satisfies Child,
            ]
          : []),
      ],
    )
  },
})
