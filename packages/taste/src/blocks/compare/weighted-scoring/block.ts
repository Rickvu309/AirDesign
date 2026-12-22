import { advise, BlockPropertyError, filled, gridMost, keysOf, list, share, text, counts } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type Child, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, readTable, ruledRows, underRule } from "../../../families/tables/index.js"

const rules = counts({ fewest: 2, most: 5, fewestCriteria: 2, mostCriteria: 7 })
const band = "{space.150}"
const gutter = "{space.200}"
const notScored = "Not scored"
const incomplete = "Incomplete"
const money = /\b(cost|costs|price|prices|budget|spend|spending)\b/iu
const score = /^\d+(?:\.\d+)?$/u
const quoted = (said: string) => JSON.stringify(said)

type Option = {
  readonly row: readonly string[]
  readonly scores: readonly (number | undefined)[]
  readonly total?: number
}

export const weightedScoring = defineBlock({
  name: "weighted-scoring",
  evidence: ["A shortlist with comparable criteria", "Alternatives with comparable criteria"],
  purpose: "Score a shortlist on weighted criteria into one total each.",
  guidance:
    "Options as rows, the header first with two to seven criteria after the option names; give each criterion its weight in weights, in percent, adding to 100. Score every option on every criterion on the one scale scale names; an empty score reads Not scored and that option's total reads Incomplete. The block works out each weighted total and orders the options by it, best first. Name the current or do-nothing option in baseline. Set focus to the chosen option, and when it is not the highest total, say why in reason. Keep cost out of the criteria and show it beside the totals elsewhere. Options against criteria with no weights go to the options table; a public spending shortlist with money costs and benefits to cost benefit.",
  layout: "grid",
  minimum: { w: "{sizing.weightedScoring.minimum.w}" },
  props: {
    title: text("Weighted scores by option", 'the table heading, or "" to omit it'),
    rows: list(
      list(text(""), [], gridMost.columns - 1),
      [
        ["Option", "Service quality", "Room to grow", "Ease of delivery", "Staff support"],
        ["Keep in-house", "50", "30", "90", "85"],
        ["Outsource", "70", "85", "45", "40"],
        ["Shared service", "80", "75", "65", "70"],
        ["Hybrid model", "75", "70", "55", "60"],
      ],
      gridMost.rows,
      "rows of text cells: the header first with the criteria after the option names, then one row per option with a score for each criterion",
    ),
    weights: list(
      share,
      [35, 25, 20, 20],
      gridMost.columns,
      "each criterion's weight in percent, in the header's order, adding to 100",
    ),
    scale: filled("Scored from 0, worst, to 100, best", "the scale every score is on, with both ends named"),
    baseline: filled("Keep in-house", "the current or do-nothing option's name"),
    focus: text("Shared service", 'the chosen option\'s name, or "" while none is chosen'),
    reason: text("", "why the chosen option was picked when its total is not the highest"),
  },
  variants: [],
  build: ({ title, rows, weights, scale, baseline, focus, reason }, kit) => {
    const block = "weighted-scoring"
    const { header, body, names } = readTable(block, rows, [], ["Highlight"], ["Header", "Scale", "Reason"])
    const criteria = header.slice(1)
    if (criteria.length === 0)
      throw new BlockPropertyError("rows", `${block}: give at least one criterion as a column after the option names.`)
    if (criteria.length < rules.fewestCriteria || criteria.length > rules.mostCriteria)
      advise(
        "rows",
        "block-count",
        criteria.length < rules.fewestCriteria
          ? "1 criterion needs no weights; this block reads best with two to seven. Add a criterion, or rank the options in a bar block."
          : `${String(criteria.length)} criteria are more than the ${String(rules.mostCriteria)} a weighted score reads well with. Group them under a few named objectives, and score the groups.`,
      )
    if (body.length < rules.fewest || body.length > rules.most)
      advise(
        "rows",
        "block-count",
        body.length < rules.fewest
          ? "1 option has nothing to score against; this block reads best with two to five. Score the options it was chosen over."
          : `${String(body.length)} options are more than the ${String(rules.most)} a weighted score reads well with. Screen the list first, and keep the full list in a backup table.`,
      )
    const priced = criteria.find((criterion) => money.test(criterion))
    if (priced !== undefined)
      advise(
        "rows",
        "block-form",
        `${quoted(priced)} scores cost as a criterion, which hides the money inside the total. Show cost beside the totals instead.`,
      )
    if (weights.length !== criteria.length)
      throw new BlockPropertyError(
        "weights",
        `${block}: give one weight for each of the ${String(criteria.length)} criteria.`,
      )
    const sum = weights.reduce((total, weight) => total + weight, 0)
    if (Math.round(sum) !== fixedFacts.percentPerWhole)
      throw new BlockPropertyError("weights", `${block}: the weights add to ${String(sum)}%. Make them add to 100%.`)
    const options: readonly Option[] = body.map((row) => {
      const scores = row.slice(1).map((cell) => {
        const said = cell.trim()
        if (said === "") return undefined
        if (!score.test(said))
          throw new BlockPropertyError(
            "rows",
            `${block}: ${quoted(row[0] ?? "")} has the score ${quoted(said)}. Write a number on the scale, or leave it empty while it is not scored.`,
          )
        return Number(said)
      })
      const total = scores.every((value) => value !== undefined)
        ? scores.reduce<number>((sum, value, at) => sum + (value! * weights[at]!) / fixedFacts.percentPerWhole, 0)
        : undefined
      return { row, scores, ...(total === undefined ? {} : { total }) }
    })
    const named = (said: string) => options.findIndex(({ row }) => row[0]?.trim() === said.trim())
    if (named(baseline) < 0)
      throw new BlockPropertyError(
        "baseline",
        `${block}: baseline names no option. Score the current or do-nothing option with the others and name it here.`,
      )
    const wanted = focus.trim()
    if (wanted !== "" && named(wanted) < 0)
      throw new BlockPropertyError("focus", `${block}: focus names no option. Give the chosen option's name, or "".`)
    const ranked = options.toSorted((left, right) => (right.total ?? -1) - (left.total ?? -1))
    const best = ranked[0]!
    if (wanted !== "" && best.row[0]?.trim() !== wanted && reason.trim() === "")
      advise(
        "reason",
        "block-form",
        `${quoted(wanted)} is chosen but ${quoted(best.row[0] ?? "")} has the highest total, so a reader will ask why. Say why in reason.`,
      )
    const keys = keysOf(
      ranked.map(({ row }) => row[0] ?? ""),
      (at) => `Option ${String(at + 1)}`,
      ["Header", "Scale", "Reason"],
    )
    const totalColumn = header.length
    const holder = (column: number, kind: "head" | "body", children: readonly Child[]): Child => {
      const frame = column === 0 && kind === "body" ? rowFrame : columnFrame
      return frame(
        column === totalColumn ? "Total" : (names[column] ?? ""),
        {
          cell: { row: 0, col: column },
          sizing: { w: "fill", h: "fill" },
          gap: "{space.100}",
          padding: { t: band, r: gutter, b: band, l: column === 0 ? gutter : 0 },
          align:
            column === 0
              ? kind === "head"
                ? "bottom-left"
                : "top-left"
              : kind === "head"
                ? "bottom-right"
                : "top-right",
        },
        children,
      )
    }
    const heads = [
      ...header.map((said, column) =>
        holder(column, "head", [
          kit.part("label", {
            name: "Name",
            text: said,
            size: "small",
            align: column === 0 ? "left" : "right",
            emphasis: "muted",
          }),
          ...(column === 0
            ? []
            : [
                kit.part("label", {
                  name: "Weight",
                  text: `${String(weights[column - 1])}%`,
                  size: "caption",
                  align: "right",
                }),
              ]),
        ]),
      ),
      holder(totalColumn, "head", [
        kit.part("label", { name: "Name", text: "Weighted total", size: "small", align: "right", emphasis: "muted" }),
      ]),
    ]
    const chosen = (option: Option) => wanted !== "" && option.row[0]?.trim() === wanted
    const entries = (option: Option): readonly Child[] => [
      ...(chosen(option)
        ? [
            kit.part(
              "highlight",
              { name: "Highlight", round: "all" },
              { cell: { row: 0, col: 0, colSpan: header.length + 1 } },
            ),
          ]
        : []),
      holder(0, "body", [
        kit.part("cell", { name: "Name", text: option.row[0] ?? "", weight: chosen(option) ? "bold" : "regular" }),
        ...(option.row[0]?.trim() === baseline.trim() ? [kit.part("tag", { name: "Baseline", text: "Current" })] : []),
        ...(chosen(option) ? [kit.part("tag", { name: "Chosen", text: "Chosen", emphasis: "emphasised" })] : []),
      ]),
      ...option.scores.map((value, at) =>
        holder(at + 1, "body", [
          value === undefined
            ? kit.part("label", { name: "Score", text: notScored, size: "caption", align: "right", emphasis: "muted" })
            : kit.part("value-label", { name: "Score", text: String(value), align: "right", table: "body" }),
        ]),
      ),
      holder(totalColumn, "body", [
        option.total === undefined
          ? kit.part("label", { name: "Score", text: incomplete, size: "caption", align: "right", emphasis: "muted" })
          : kit.part("value-label", {
              name: "Score",
              text: String(Math.round(option.total)),
              align: "right",
              table: "body",
              weight: "bold",
            }),
      ]),
    ]
    const grid = gridOf(
      [
        { fr: "{layout.region.weightedScoring.optionShare}" },
        ...criteria.map(() => ({ fr: 1 })),
        { fr: "{layout.region.weightedScoring.totalShare}" },
      ],
      0,
      underRule,
    )
    return columnFrame(
      "Weighted scoring",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        gap: "{space.100}",
      },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title.trim(), size: "small" })]),
        kit.part("label", { name: "Scale", text: scale, size: "caption", emphasis: "muted" }),
        columnFrame(
          "Scores",
          { sizing: { w: "fill", h: "hug" } },
          ruledRows(kit, {
            header: heads,
            body: ranked.map(entries),
            rowNames: keys.map((key) => `Option: ${key}`),
            total: false,
            grid,
          }),
        ),
        ...(reason.trim() === "" ? [] : [kit.part("note", { name: "Reason", text: reason })]),
      ],
    )
  },
  advice: "Group the criteria under a few named objectives, or screen the options down to the shortlist.",
})
