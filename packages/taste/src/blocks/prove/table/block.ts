import { text } from "../../../block-props.js"
import { titleMeaning } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { sourceProperty } from "../../../families/charts/source-line.js"
import { tableAdvice, tableFrame, tableProps } from "../../../families/tables/table.js"

export const table = defineBlock({
  name: "table",
  evidence: ["Exact figures, budgets or capacity by period"],
  purpose: "Look up exact values.",
  layout: "grid",
  minimum: { w: "{sizing.table.minimum.w}" },
  guidance:
    "Put the numbers the reader compares down a column. The first row is the header with each column's unit, the first column names the rows, and a last row starting Total becomes the total under a rule. More rows than a slide's body holds are refused: total the rest or split the slide. State the finding in the title.",
  props: {
    title: text("", titleMeaning),
    ...tableProps([
      ["Segment", "FY26 revenue, $M", "Share, %", "Growth, %"],
      ["Enterprise", "18.6", "37", "18"],
      ["Mid-market", "14.9", "30", "14"],
      ["Small business", "7.9", "16", "4"],
      ["Partners", "3.0", "6", "−6"],
      ["Public sector", "2.9", "6", "21"],
      ["Online", "2.6", "5", "37"],
      ["Total", "49.9", "100", "13"],
    ]),
    source: sourceProperty,
  },
  variants: [],
  build: (props, kit) => tableFrame("table", "Table", props, kit, false, "{layout.region.body.w}", props.title.trim()),
  advice: tableAdvice,
})
