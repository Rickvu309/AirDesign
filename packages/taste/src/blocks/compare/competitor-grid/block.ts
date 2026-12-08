import {
  BlockPropertyError,
  filled,
  gridMost,
  keysOf,
  list,
  picture,
  records,
  text,
  counts,
} from "../../../block-props.js"
import { type Child, columnFrame, noPadding, originBox, rowFrame } from "../../../block-tree.js"
import { type Answer, answerKey, answerMark, answerOf } from "../../../families/tables/answer-marks.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { gridOf, readTable, ruledRows, shared, underRule } from "../../../families/tables/table.js"
import { numberColumn } from "../../../families/tables/table-values.js"

const rules = counts({ fewest: 3, most: 15, fewestAttributes: 2, mostAttributes: 6 })
const band = "{space.150}"
const gutter = "{space.200}"
const words = { has: "Yes", partly: "Partly", lacks: "No", unknown: "Not known" } as const
const spared = /^n\/a$/iu
const notApplicable = "N/A"

type Kind = "marks" | "figures" | "words"

function kindOf(cells: readonly string[]): Kind {
  const given = cells.filter((cell) => cell.trim() !== "" && !spared.test(cell.trim()))
  if (given.length > 0 && given.every((cell) => answerOf(cell) !== undefined)) return "marks"
  return numberColumn(cells.filter((cell) => !spared.test(cell.trim()))) ? "figures" : "words"
}

export const competitorGrid = defineBlock({
  name: "competitor-grid",
  evidence: ["Alternatives with comparable criteria"],
  purpose: "Map where each competitor stands on what matters.",
  guidance:
    "Use title to state what the grid shows. One row per competitor, the header row first with the attributes as columns: two to six attributes that mix figures, yes or no, and short words. Put our company first and set focus to its name, so its row is the only one set apart; order the rest by size or by the attribute the title argues about. A column of yes, partly and no draws marks the key spells out. Leave a cell empty where the answer is not known and it reads as a dash the key explains; write n/a where the attribute does not apply. Give a competitor's logo in logos to show it instead of its name. One figure per player goes to the ranking table, many yes-or-no features to the feature matrix.",
  layout: "grid",
  minimum: { w: "{sizing.competitorGrid.minimum.w}" },
  props: {
    title: text("", "the takeaway from the comparison, or empty when the slide already has a title"),
    rows: list(
      list(text(""), [], gridMost.columns),
      [
        ["Company", "Customers", "Pricing", "Self-serve", "Regions"],
        ["Ours", "12,000", "Per seat", "yes", "EU, US"],
        ["Northwind", "48,000", "Per seat", "yes", "EU, US, Asia"],
        ["Contoso", "31,000", "Per account", "no", "US"],
        ["Fabrikam", "9,500", "Per seat", "partly", "EU"],
        ["Tailspin", "", "Per usage", "yes", "US, Asia"],
      ],
      gridMost.rows,
      "rows of text cells: the header first with the attributes, then one row per competitor with its name first",
    ),
    focus: text("Ours", 'our company\'s name from the first column, or "" for none'),
    logos: records({ company: filled(""), picture: picture() }, [], { min: 0, max: rules.most }),
  },
  variants: [],
  build: ({ title, rows, focus, logos }, kit) => {
    const block = "competitor-grid"
    const { header, body, names, rowNames } = readTable(block, rows, [], ["Highlight"], ["Header", "Key"])
    const attributes = header.length - 1
    if (body.length < rules.fewest)
      throw new BlockPropertyError(
        "rows",
        `${block}: map at least three competitors. Two players go head to head in the comparison block.`,
      )
    if (body.length > rules.most)
      throw new BlockPropertyError(
        "rows",
        `${block}: keep at most fifteen competitors. Keep the players the title is about and sum the rest in one last row, such as Other players (12).`,
      )
    if (attributes < rules.fewestAttributes)
      throw new BlockPropertyError(
        "rows",
        `${block}: compare the field on at least two attributes. One figure per player goes to the ranking table or a bar.`,
      )
    if (attributes > rules.mostAttributes)
      throw new BlockPropertyError(
        "rows",
        `${block}: compare the field on at most six attributes. Keep the ones the title argues about, or split them across two slides with the players in the same order.`,
      )
    const wanted = focus.trim()
    const ours = wanted === "" ? -1 : body.findIndex((row) => row[0]?.trim() === wanted)
    if (wanted !== "" && ours < 0)
      throw new BlockPropertyError(
        "focus",
        `${block}: focus names no competitor. Give our company's name from the first column, or "" for none.`,
      )
    const kinds = header.map((_, column) => kindOf(body.map((row) => row[column] ?? "")))
    const pictureOf = new Map(logos.map(({ company = "", picture: logo = "" }) => [company.trim(), logo]))
    const shown: Answer[] = []
    const entry = (said: string, column: number): Child => {
      const words = said.trim()
      if (spared.test(words))
        return kit.part("label", { name: "Value", text: notApplicable, size: "small", emphasis: "muted" })
      if (words === "" || kinds[column] === "marks") {
        const answer = answerOf(words) ?? "unknown"
        shown.push(answer)
        return answerMark(kit, answer)
      }
      return kit.part("cell", { name: "Value", text: words, align: kinds[column] === "figures" ? "end" : "start" })
    }
    const alignOf = (column: number, kind: "head" | "body") => {
      if (column === 0) return kind === "head" ? "bottom-left" : "center-left"
      const placed = kinds[column] === "marks" ? "center" : kinds[column] === "figures" ? "right" : "left"
      return `${kind === "head" ? "bottom" : "center"}-${placed}` as const
    }
    const holder = (column: number, kind: "head" | "body", children: readonly Child[]): Child =>
      rowFrame(
        names[column] ?? "",
        {
          cell: { row: 0, col: column },
          sizing: { w: "fill", h: "fill" },
          padding: { t: kind === "head" ? gutter : band, r: gutter, b: band, l: gutter },
          align: alignOf(column, kind),
        },
        children,
      )
    const nameOf = (said: string): Child => {
      const logo = pictureOf.get(said.trim()) ?? ""
      return logo === ""
        ? kit.part("cell", { name: "Name", text: said, weight: "bold" })
        : kit.part("logo", { name: "Name", company: said, picture: logo, align: "left", on: "slide" })
    }
    const heads = header.map((said, column) =>
      holder(column, "head", [
        kit.part("label", {
          name: "Name",
          text: said,
          size: "small",
          align: column === 0 || kinds[column] === "words" ? "left" : kinds[column] === "marks" ? "center" : "right",
          emphasis: "muted",
        }),
      ]),
    )
    const player = (row: readonly string[], at: number): readonly Child[] => [
      ...(at === ours
        ? [
            kit.part(
              "highlight",
              { name: "Highlight", round: "all" },
              { cell: { row: 0, col: 0, colSpan: header.length } },
            ),
          ]
        : []),
      ...row.map((said, column) => holder(column, "body", [column === 0 ? nameOf(said) : entry(said, column)])),
    ]
    const players = body.map(player)
    const nameShare = kit.number("{layout.region.competitorGrid.nameShare}")
    const nameColumn = (attributes * nameShare) / (1 - nameShare)
    const grid = gridOf(shared([nameColumn, ...header.slice(1).map(() => 1)]), 0, underRule)
    const titleName = keysOf(["Title"], () => "Headline", rowNames)[0]!
    return columnFrame(
      "Competitor grid",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" } },
      [
        ...(title.trim() === ""
          ? []
          : [
              rowFrame(
                titleName,
                { sizing: { w: "fill", h: "hug" }, padding: { ...noPadding, l: gutter, b: "{gap.group}" } },
                [kit.part("header", { name: "Heading", text: title })],
              ),
            ]),
        ...(shown.length === 0
          ? []
          : [
              rowFrame("Key", { sizing: { w: "fill", h: "hug" }, align: "center-center" }, [
                rowFrame("Glossary", { sizing: { w: "hug", h: "hug" } }, [answerKey(kit, shown, words)]),
              ]),
            ]),
        ...ruledRows(kit, { header: heads, body: players, rowNames, total: false, grid }),
      ],
    )
  },
  advice: "Keep the players and attributes the title argues about, and sum the rest in one Other players row.",
})
