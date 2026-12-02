import { BlockPropertyError, gridMost, list, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { type Answer, answerKey, answerMark, readAnswer } from "./answer-marks.js"
import { defineBlock } from "./define-block.js"
import { gridOf, readTable, ruledRows, shared, stacked, underRule } from "./table.js"

const rules = counts({ fewest: 2, most: 8, fewestFeaturesForTwo: 6, ungrouped: 10 })
const band = "{space.100}"
const gutter = "{space.200}"
const words = { has: "Has", partly: "Partly", lacks: "Lacks", unknown: "Not known" } as const

export const featureMatrix = defineBlock({
  name: "feature-matrix",
  need: "compare",
  purpose: "Show which products have which features.",
  guidance:
    "Features as rows, three to eight products as columns, the header row first with the products' names. Answer every cell with yes, partly or no; leave it empty only where the answer is not known, and it reads as a dash the key explains. The block draws the marks and spells them out once in a key above the table. Name every product, ours included, and set focus to the product the title is about, such as ours, to set its column apart. Past ten features, group them under named headings: a row that carries only a name opens a group. For a pick among a few options use the options table, for ratings the scorecard, for rivals on mixed attributes the competitor grid.",
  layout: "grid",
  minimum: { w: "{sizing.featureMatrix.minimum.w}" },
  props: {
    rows: list(
      list(text(""), [], gridMost.columns),
      [
        ["Feature", "Ledger", "Atlas", "Beacon", "Corvus", "Meridian"],
        ["Offline editing", "yes", "yes", "partly", "no", "yes"],
        ["Single sign-on", "yes", "yes", "yes", "yes", "no"],
        ["Audit trail", "yes", "partly", "no", "yes", "no"],
        ["Version history", "yes", "yes", "yes", "partly", "yes"],
        ["Custom roles", "yes", "no", "partly", "yes", "no"],
        ["Data residency in the EU", "yes", "no", "no", "", "yes"],
        ["Live co-editing", "yes", "yes", "no", "no", "partly"],
        ["Public API", "partly", "yes", "yes", "no", "no"],
      ],
      gridMost.rows,
      "rows of text cells: the header first with the products' names, then one row per feature with yes, partly, no or an empty cell for each product; a row that carries only a name opens a group",
    ),
    focus: text("Ledger", 'the product the title is about, such as ours, from the header row, or "" for none'),
  },
  variants: [],
  build: ({ rows, focus }, kit) => {
    const block = "feature-matrix"
    const grouped = rows.slice(1).map((row) => row.length === 1 && (row[0] ?? "").trim() !== "")
    const { header, body, names, rowNames } = readTable(block, rows, [], ["Highlight"], ["Header", "Key"])
    const products = header.length - 1
    const features = grouped.filter((group) => !group).length
    if (products < rules.fewest)
      throw new BlockPropertyError(
        "rows",
        `${block}: give at least two products, each a column after the feature names.`,
      )
    if (products === rules.fewest && features < rules.fewestFeaturesForTwo)
      throw new BlockPropertyError(
        "rows",
        `${block}: two products on fewer than six features do not need a matrix. Set them side by side with the comparison block.`,
      )
    if (products > rules.most)
      throw new BlockPropertyError(
        "rows",
        `${block}: keep at most eight products as columns. Cut to the products the title is about, or split the field across two slides with the same feature rows in the same order.`,
      )
    if (features > rules.ungrouped && !grouped.some(Boolean))
      throw new BlockPropertyError(
        "rows",
        `${block}: more than ten features need named groups. Open each group with a row that carries only its name, and move the features that do not tell the products apart to a backup slide.`,
      )
    const wanted = focus.trim()
    const pick = wanted === "" ? -1 : header.findIndex((cell, at) => at > 0 && cell.trim() === wanted)
    if (wanted !== "" && pick < 0)
      throw new BlockPropertyError(
        "focus",
        `${block}: focus names no product. Give a product's name from the header row, or "" for none.`,
      )
    const marked = body.map((row, at) =>
      grouped[at] === true ? [] : row.slice(1).map((cell) => readAnswer(block, "rows", cell)),
    )
    const holder = (column: number, kind: "head" | "body", children: readonly Child[]): Child => ({
      type: "frame",
      name: names[column] ?? "",
      props: {
        cell: { row: 0, col: column },
        sizing: { w: "fill", h: "fill" },
        layout: {
          mode: "row",
          gap: 0,
          padding: { t: kind === "head" ? gutter : band, r: column === 0 ? gutter : 0, b: band, l: 0 },
          align: column === 0 ? "top-left" : kind === "head" ? "bottom-center" : "center-center",
        },
      },
      children,
    })
    const last = body.length - 1
    const bandAt = (round: "top" | "bottom" | "none") =>
      pick < 0 ? [] : [kit.part("highlight", { name: "Highlight", round }, { cell: { row: 0, col: pick } })]
    const heads = [
      ...bandAt("top"),
      ...header.map((said, column) =>
        holder(column, "head", [
          kit.part("label", {
            name: "Name",
            text: said,
            size: "small",
            align: column === 0 ? "left" : "center",
            emphasis: column === 0 ? "muted" : "default",
          }),
        ]),
      ),
    ]
    const group = (said: string, at: number): readonly Child[] => [
      ...bandAt(at === last ? "bottom" : "none"),
      {
        type: "frame",
        name: names[0] ?? "",
        props: {
          cell: { row: 0, col: 0, colSpan: header.length },
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "row", gap: 0, padding: { t: gutter, r: 0, b: band, l: 0 }, align: "top-left" },
        },
        children: [kit.part("cell", { name: "Name", text: said, weight: "bold" })],
      },
    ]
    const feature = (row: readonly string[], at: number): readonly Child[] => [
      ...bandAt(at === last ? "bottom" : "none"),
      holder(0, "body", [kit.part("cell", { name: "Name", text: row[0] ?? "" })]),
      ...marked[at]!.map((answer, column) => holder(column + 1, "body", [answerMark(kit, answer)])),
    ]
    const counted = Math.max(products, rules.fewest)
    const labelShare = kit.number("{layout.region.featureMatrix.labelShare}")
    const labels = (counted * labelShare) / (1 - labelShare)
    const grid = gridOf(shared([labels, ...header.slice(1).map(() => 1)]), 0, underRule)
    const shown: readonly Answer[] = marked.flat()
    return {
      type: "frame",
      name: "Feature matrix",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: stacked,
      },
      children: [
        answerKey(kit, shown, words),
        ...ruledRows(kit, {
          header: heads,
          body: body.map((row, at) => (grouped[at] === true ? group(row[0] ?? "", at) : feature(row, at))),
          rowNames,
          total: false,
          grid,
          heading: (at) => grouped[at] === true,
        }),
      ],
    }
  },
  advice:
    "Move the features that do not tell the products apart to a backup slide, or split the products across two slides.",
})
