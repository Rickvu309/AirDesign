import { advise, BlockPropertyError, gridMost, items, list, text, counts } from "../../../tree/index.js"
import { type Child, columnFrame, originBox, plotFrame, rowFrame } from "../../../tree/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { type Column, gridOf, readTable, ruledRows, stacked, underRule } from "../../../families/tables/index.js"

const rules = counts({ fewest: 2, mostMeasures: 3, listed: 11 })
const band = "{space.150}"
const gutter = "{space.200}"
const figure = /-?\d[\d,]*(?:\.\d+)?/u
const missing = /^(?:n\/a|\u2014|-)?$/iu
const quoted = (said: string) => JSON.stringify(said)

const amountOf = (said: string) => {
  const found = figure.exec(said.replace("−", "-"))?.[0]
  return found === undefined ? undefined : Number(found.replaceAll(",", ""))
}

export const benchmarkTable = defineBlock({
  name: "benchmark-table",
  evidence: ["Alternatives with comparable criteria"],
  purpose: "Show where each item stands against one standard per measure.",
  guidance:
    'Items as rows, the header first with one to three measures after the item names, each with its unit. Give each measure its standard in standards, one per measure in the header\'s order, named in words for what it is, such as "England average" or "Target", and its number in value; the label prints the name, then the value. The block draws it as one line down that measure\'s rows and labels it. Every item gets a bar on its measure\'s own scale from zero. Rank the rows by the measure the title is about, or keep a stated natural order. Set focus to the item the title is about to colour only its bars. Write n/a for a missing value: it draws no bar. A different target for each item goes to target against actual; a top ten with no standard to the ranked list.',
  layout: "grid",
  minimum: { w: "{sizing.benchmarkTable.minimum.w}" },
  props: {
    title: text("", titleMeaning),
    rows: list(
      list(text(""), [], gridMost.columns),
      [
        ["Region", "GP visits per person, 2025", "Cost per visit, £"],
        ["North East", "5.4", "36"],
        ["North West", "5.1", "35"],
        ["Yorkshire", "4.9", "33"],
        ["Midlands", "4.6", "34"],
        ["South West", "4.4", "31"],
        ["South East", "4.2", "32"],
        ["London", "3.9", "38"],
      ],
      gridMost.rows,
      "rows of text cells: the header first with one to three measures after the item names, then one row per item with its value for each measure",
    ),
    standards: items(
      ["name", "value"],
      [
        { name: "England average", value: "4.6" },
        { name: "England average", value: "34" },
      ],
      { min: 1, max: rules.listed, best: "1 to 3" },
    ),
    focus: text("North East", 'the item the title is about, from the first column, or "" for none'),
  },
  variants: [],
  build: ({ title, rows, standards, focus }, kit) => {
    const block = "benchmark-table"
    const heading = title.trim()
    const reserved = heading === "" ? ["Header"] : ["Header", "Title"]
    const { header, body, names, rowNames } = readTable(block, rows, [], [], reserved)
    const measures = header.length - 1
    if (measures < 1)
      throw new BlockPropertyError("rows", `${block}: give at least one measure as a column after the item names.`)
    if (measures > rules.mostMeasures)
      advise(
        "rows",
        "block-count",
        `${String(measures)} measures are more than the ${String(rules.mostMeasures)} a benchmark table reads well with. Give each further measure its own slide on the same rows.`,
      )
    if (body.length < rules.fewest)
      advise("rows", "block-count", "1 item makes a thin benchmark. Add the items it is compared with.")
    if (standards.length !== measures)
      throw new BlockPropertyError(
        "standards",
        `${block}: give one standard for each of the ${String(measures)} measures, in the header's order. A different target for each item goes to target against actual.`,
      )
    const lines = standards.map(({ name, value }, at) => {
      const level = amountOf(value)
      if (level === undefined || name.trim() === "")
        throw new BlockPropertyError(
          "standards",
          `${block}: the standard for ${quoted(header[at + 1] ?? "")} needs its name and a value, such as England average and 4.6.`,
        )
      return { name: name.trim(), value: value.trim(), level }
    })
    const values = body.map((row) =>
      row.slice(1).map((cell) => {
        const said = cell.trim()
        if (missing.test(said)) return undefined
        const value = amountOf(said)
        if (value === undefined || value < 0)
          throw new BlockPropertyError(
            "rows",
            `${block}: ${quoted(row[0] ?? "")} has ${quoted(said)}, which is not a value at or above zero. Write the value, or n/a while it is missing.`,
          )
        return value
      }),
    )
    const wanted = focus.trim()
    if (wanted !== "" && !body.some((row) => row[0]?.trim() === wanted))
      throw new BlockPropertyError("focus", `${block}: focus names no item. Give an item's name, or "" for none.`)
    const scales = lines.map(
      ({ level }, measure) =>
        ({
          kind: "linear",
          min: 0,
          max: Math.max(level, ...values.flatMap((row) => (row[measure] === undefined ? [] : [row[measure]!]))),
        }) as const,
    )
    const barFill = kit.number("{layout.region.benchmarkTable.barFill}")
    const plotOf = (measure: number, children: readonly Child[]): Child =>
      plotFrame(
        names[measure + 1] ?? "",
        {
          cell: { row: 0, col: measure * 2 + 2 },
          sizing: { w: "fill", h: "fill" },
          x: scales[measure]!,
          y: {
            kind: "band",
            count: 1,
            share: barFill,
            max: "{chart.columnMax}",
          },
          padding: { t: 0, r: gutter, b: 0, l: "{space.100}" },
        },
        children,
      )
    const reference = (measure: number) =>
      kit.part(
        "reference-line",
        { name: "Standard", orientation: "vertical" },
        { plot: { x: lines[measure]!.level, align: "center-center" } },
      )
    const heads = [
      columnFrame(
        names[0] ?? "",
        {
          cell: { row: 0, col: 0 },
          sizing: { w: "fill", h: "fill" },
          padding: { t: gutter, r: gutter, b: band, l: 0 },
          align: "bottom-left",
        },
        [kit.part("label", { name: "Name", text: header[0] ?? "", size: "small", emphasis: "muted" })],
      ) satisfies Child,
      ...lines.map(({ name, value }, measure): Child =>
        columnFrame(
          names[measure + 1] ?? "",
          {
            cell: { row: 0, col: measure * 2 + 1, colSpan: 2 },
            sizing: { w: "fill", h: "fill" },
            gap: "{space.100}",
            padding: { t: gutter, r: 0, b: band, l: gutter },
            align: "bottom-left",
          },
          [
            kit.part("label", { name: "Name", text: header[measure + 1] ?? "", size: "small", emphasis: "muted" }),
            rowFrame("Standard", { sizing: { w: "fill", h: "hug" }, gap: "{space.100}", align: "center-left" }, [
              kit.part(
                "reference-line",
                { name: "Mark", orientation: "vertical" },
                { sizing: { w: "fixed", h: "fill" } },
              ),
              kit.part("label", { name: "Words", text: `${name} ${value}`, size: "caption", fit: "hug" }),
            ]),
          ],
        ),
      ),
    ]
    const item = (row: readonly string[], at: number): readonly Child[] => {
      const lit = wanted === "" || row[0]?.trim() === wanted
      return [
        columnFrame(
          names[0] ?? "",
          {
            cell: { row: 0, col: 0 },
            sizing: { w: "fill", h: "fill" },
            padding: { t: band, r: gutter, b: band, l: 0 },
            align: "center-left",
          },
          [kit.part("cell", { name: "Name", text: row[0] ?? "", weight: lit && wanted !== "" ? "bold" : "regular" })],
        ),
        ...values[at]!.flatMap((value, measure): readonly Child[] => [
          rowFrame(
            `${names[measure + 1] ?? ""} value`,
            {
              cell: { row: 0, col: measure * 2 + 1 },
              sizing: { w: "fill", h: "fill" },
              padding: { t: band, r: 0, b: band, l: gutter },
              align: "center-right",
            },
            [
              kit.part("value-label", {
                name: "Value",
                table: "body",
                text: (row[measure + 1] ?? "").trim(),
                align: "right",
                emphasis: lit ? "default" : "muted",
              }),
            ],
          ),
          plotOf(measure, [
            ...(value === undefined || value === 0
              ? []
              : [
                  kit.part(
                    "bar",
                    { name: "Bar", emphasis: lit ? "default" : "muted", orientation: "horizontal" },
                    { plot: { x: [0, value], y: 0 } },
                  ),
                ]),
            reference(measure),
          ]),
        ]),
      ]
    }
    const grid = gridOf(
      [
        { fr: "{layout.region.benchmarkTable.nameShare}" },
        ...lines.flatMap<Column>(() => [{ fr: "{layout.region.benchmarkTable.valueShare}" }, { fr: 1 }]),
      ],
      0,
      underRule,
    )
    return {
      type: "frame",
      name: "Benchmark table",
      props: {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        layout: stacked,
      },
      children: [
        ...(heading === "" ? [] : [kit.part("header", { name: "Title", text: heading, size: "small" })]),
        ...ruledRows(kit, { header: heads, body: body.map(item), rowNames, total: false, grid }),
      ],
    }
  },
  advice: "Keep the items the message needs and sum the rest in one Other row placed last.",
})
