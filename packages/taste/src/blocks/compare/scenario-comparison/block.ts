import { itemOrder, BlockPropertyError, filled, items, keysOf, list, text, counts } from "../../../block-props.js"
import { type CardRow, cardColumns } from "../../../families/tables/card-columns.js"
import { titleMeaning, withTitle } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"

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
      { min: rules.fewest, max: rules.most },
    ),
    assumptions: list(
      list(text(""), [], rules.most),
      [
        ["Volume falls 3% a year", "Volume grows 2% a year", "Volume grows 5% a year"],
        ["Prices stay flat", "Prices rise 2% a year", "Prices rise 3% a year"],
        ["Steel costs rise 5% a year", "Steel costs rise 2% a year", "Steel costs stay flat"],
      ],
      rules.assumptions,
      "a list of one to four assumptions, each a list with one text per case in order",
    ),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ title, measure, cases, assumptions, marker }, kit) => {
    if (assumptions.length === 0)
      throw new BlockPropertyError(
        "assumptions",
        "scenario-comparison: state the assumptions that produce each case's figure, one row per assumption.",
      )
    const short = assumptions.findIndex((row) => row.length !== cases.length)
    if (short >= 0)
      throw new BlockPropertyError(
        "assumptions",
        `scenario-comparison: assumption ${String(short + 1)} gives ${String(assumptions[short]!.length)} texts for ${String(cases.length)} cases. Give one text per case, in order.`,
      )
    const tagged = cases.filter(({ likelihood }) => likelihood.trim() !== "").length
    if (tagged > 0 && tagged < cases.length)
      throw new BlockPropertyError(
        "cases",
        "scenario-comparison: give a likelihood to every case, in the same format, or to none. A likelihood on some cases only reads as the likely one.",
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
          ...(tagged === 0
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
