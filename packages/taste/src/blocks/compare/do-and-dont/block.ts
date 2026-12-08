import { BlockPropertyError, items, names, text } from "../../../block-props.js"
import { titleMeaning, withTitle } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { pairedFrame } from "../../../families/tables/table.js"

export const doAndDont = defineBlock({
  name: "do-and-dont",
  evidence: ["Paired examples of behaviour or beliefs to correct"],
  purpose: "Give guidance by contrast.",
  guidance:
    "One to five pairs, each a do and the don't about the same thing, do on the left. Make each don't say what is wrong with it, so the reader sees the fault and its fix together. Above five pairs, split the guidance across slides by theme. Points about what is true rather than what to do go to pros and cons.",
  layout: "grid",
  minimum: { w: "{sizing.doAndDont.minimum.w}" },
  props: {
    title: text("", titleMeaning),
    headings: names(["Do", "Don’t"], { min: 2, max: 2 }),
    pairs: items(
      ["do", "dont"],
      [
        {
          do: "Lead with the finding: “New onboarding cut churn by 4 points”",
          dont: "Use a topic title: “Churn update” leaves out what changed",
        },
        {
          do: "Round to what the decision needs: $4.2M",
          dont: "Print every digit: $4,213,587.62 hides the size behind its precision",
        },
        {
          do: "Start bars at zero so their lengths compare",
          dont: "Cut the axis to stretch a gap: a 3% change looks like 30%",
        },
        {
          do: "Name the source and its date under each chart",
          dont: "Leave numbers unsourced: the board cannot check them",
        },
      ],
      { min: 1, max: 5 },
    ),
  },
  variants: [],
  build: ({ title, headings, pairs }, kit) => {
    const half = pairs.findIndex(({ do: right, dont: wrong }) => right.trim() === "" || wrong.trim() === "")
    if (half >= 0)
      throw new BlockPropertyError(
        "pairs",
        `do-and-dont: pair ${String(half + 1)} has only one half. Write both the do and the don't about the same thing; a point with no fix belongs in a warning.`,
      )
    const [doHeading = "", dontHeading = ""] = headings
    const table = pairedFrame(kit, {
      root: "Do and don't",
      sides: ["Do", "Don’t"],
      headings: [doHeading, dontHeading],
      pairs: pairs.map(({ do: right, dont: wrong }) => [right.trim(), wrong.trim()] as const),
    })
    return withTitle(kit, title, table)
  },
  advice: "Keep the pairs that matter on this slide and move the rest to a second do and don't.",
})
