import {
  advise,
  gridMost,
  itemOrder,
  BlockPropertyError,
  filled,
  items,
  keysOf,
  list,
  text,
  counts,
} from "../../../tree/index.js"
import { type CardRow, cardColumns, mostCards } from "../../../families/tables/index.js"
import { titleMeaning, withTitle } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 2, most: 4, assumptions: 4 })
const unmodelled = "Not modelled"

export const scenarioComparison = defineBlock({
  name: "scenario-comparison",
  evidence: ["Costs, returns or outcomes under different assumptions"],
  purpose: "Show one plan's outcome under different assumptions.",
  guidance:
    "Two to four cases of one plan or forecast, never options to choose between: those go to the options table. Order the cases along the assumption that separates them, such as Downside, Base case, Upside, and name each for the case it is. Every case reports the same measure, named once in measure, with its figure; an empty figure reads Not modelled. Give each assumption a row with one text per case, in the cases' order, so each figure shows what produces it. Give a likelihood to every case or to none. All cases draw at one size: the block never singles out the likely one.",
  layout: "grid",
  minimum: { w: "{sizing.scenarioComparison.minimum.w}" },
  props: {
    title: text("", titleMeaning),
    measure: filled("Operating profit, 2028", "the measure every case's figure reports, with its unit or year"),
    cases: items(
      ["name", "figure", "likelihood"],
      [
        { name: "Downside", figure: "$31m", likelihood: "25% likely" },
        { name: "Base case", figure: "$48m", likelihood: "50% likely" },
        { name: "Upside", figure: "$62m", likelihood: "25% likely" },
      ],
      { min: 1, max: mostCards, best: "2 to 4" },
    ),
    assumptions: list(
      list(text(""), [], mostCards),
      [
        ["Volume falls 3% a year", "Volume grows 2% a year", "Volume grows 5% a year"],
        ["Prices stay flat", "Prices rise 2% a year", "Prices rise 3% a year"],
        ["Steel costs rise 5% a year", "Steel costs rise 2% a year", "Steel costs stay flat"],
      ],
      gridMost.rows,
      "a list of assumptions, one to four reading best, each a list with one text per case in order",
    ),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ title, measure, cases, assumptions, marker }, kit) => {
    if (cases.length < rules.fewest || cases.length > rules.most)
      advise(
        "cases",
        "block-count",
        cases.length < rules.fewest
          ? "1 case leaves nothing to compare; this block reads best with two to four. Add the case it differs from, or show the figure in a kpi block."
          : `${String(cases.length)} cases are more than the ${String(rules.most)} this block reads well with. Keep the cases the decision turns on, or put the figures in a table block.`,
      )
    if (assumptions.length === 0)
      advise(
        "assumptions",
        "block-form",
        "no assumptions are given, so a reader cannot see what produces each figure. Give one row per assumption, with one text per case.",
      )
    if (assumptions.length > rules.assumptions)
      advise(
        "assumptions",
        "block-count",
        `${String(assumptions.length)} assumptions are more than the ${String(rules.assumptions)} each case reads well with. Keep the ones that move the figure, and put the rest in a note.`,
      )
    const short = assumptions.findIndex((row) => row.length !== cases.length)
    if (short >= 0)
      throw new BlockPropertyError(
        "assumptions",
        `scenario-comparison: assumption ${String(short + 1)} gives ${String(assumptions[short]!.length)} texts for ${String(cases.length)} cases. Give one text per case, in order.`,
      )
    const tagged = cases.filter(({ likelihood }) => likelihood.trim() !== "").length
    if (tagged > 0 && tagged < cases.length)
      advise(
        "cases",
        "block-form",
        "some cases have a likelihood and some do not, so a reader takes the marked ones for the likely ones. Give every case a likelihood, or none.",
      )
    const keys = keysOf(
      cases.map(({ name }) => name),
      (at) => `Case ${String(at + 1)}`,
    )
    const assumptionKeys = keysOf(
      assumptions.map((row) => row[0] ?? ""),
      (at) => `Assumption ${String(at + 1)}`,
    )
    const rows: readonly CardRow[] = [
      {
        name: "Head",
        cells: cases.map(({ name, likelihood }) => [
          kit.part("header", { name: "Name", text: name, size: "small" }),
          ...(likelihood.trim() === ""
            ? []
            : [kit.part("tag", { name: "Likelihood", text: likelihood, appearance: "label", emphasis: "muted" })]),
        ]),
      },
      {
        name: "Figure",
        cells: cases.map(({ figure }) => [
          figure.trim() === ""
            ? kit.part("header", { name: "Figure", text: unmodelled, size: "small", emphasis: "muted" })
            : kit.part("big-number", { name: "Figure", text: figure.trim(), size: "medium" }),
          kit.part("label", { name: "Measure", text: measure, size: "caption", emphasis: "muted" }),
        ]),
      },
      ...assumptions.map((row, line) => ({
        name: `Assumption: ${assumptionKeys[line]!}`,
        close: line > 0,
        cells: row.map((words) => [
          ...(line === 0
            ? [kit.part("label", { name: "Assumes", text: "Assumes", size: "small", emphasis: "muted" })]
            : []),
          kit.part("list-item", { name: "Words", text: words, size: "small", marker }),
        ]),
      })),
    ]
    return withTitle(
      kit,
      title,
      cardColumns(kit, {
        name: "Scenarios",
        keys,
        rows,
        gutter: kit.number("{layout.region.scenarioComparison.gutterShare}"),
        joined: false,
      }),
    )
  },
  advice: "Keep three or four assumptions per case and move the rest to a note.",
})
