import { advise, counts, filled } from "../../../tree/index.js"
import { originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const most = counts({ words: 20 })
const digit = /\p{N}/u
const across = { w: "fill", h: "hug" } as const
const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length

export const headlineNumber = defineBlock({
  name: "headline-number",
  evidence: ["The figure a title claims, beside its exhibit"],
  purpose: "Show the title's number large beside the exhibit that proves it.",
  guidance:
    "Use it only when the title claims a number, once on the slide, beside the chart or table that proves it: give this block a narrow column at the right of the body, layout.region.headlineNumber.w wide and the body's full height, and the exhibit the rest, or the wider box the exhibit needs. value is the title's figure as the title writes it, with its unit, such as $654B, 90% or ~220 GW, and it must match the exhibit. words say what the figure counts in one line, such as of middle-market buyout loans came from direct lenders in 2024.",
  layout: "sequence",
  minimum: ({ value }, _form, kit) => ({
    w: Math.ceil(
      Math.max(
        kit.labelSize(value, "bigNumber").w * kit.number("{sizing.headlineNumber.figureReserve}"),
        kit.number("{sizing.headlineNumber.minimum.w}"),
      ),
    ),
    h: "{sizing.headlineNumber.minimum.h}",
  }),
  props: {
    value: filled("90%", "the number the title claims, with its unit, as the title writes it, such as $654B or 90%"),
    words: filled(
      "of middle-market buyout loans came from direct lenders in 2024",
      "what the number counts, in one line of twenty words at most",
    ),
  },
  variants: [],
  build: ({ value, words }, kit) => {
    if (!digit.test(value))
      advise(
        "value",
        "block-form",
        "the value has no digit, and this block reads best with the figure the title claims, such as $654B or 90%. A title that claims no number needs no headline number.",
      )
    if (wordsIn(words) > most.words)
      advise(
        "words",
        "block-words",
        `the line under the figure has ${String(wordsIn(words))} words, and it reads best at ${String(most.words)} or fewer. Say what the figure counts, and move the rest to the exhibit's subtitle or a footnote.`,
      )
    return kit.part(
      "tile",
      { name: "Headline number", surface: "clear" },
      {
        box: originBox("{layout.region.headlineNumber.w}", "{layout.region.body.h}"),
        sizing: { w: "fixed", h: "fixed", minH: "{sizing.headlineNumber.minimum.h}" },
        layout: {
          mode: "column",
          gap: "{space.200}",
          padding: { t: "{inset.card}", r: 0, b: "{inset.card}", l: 0 },
          align: "center-left",
        },
        children: [
          kit.part("big-number", { name: "Number", text: value.trim(), emphasis: "emphasised" }, { sizing: across }),
          kit.part("label", { name: "Words", text: words.trim() }, { sizing: across }),
        ],
      },
    )
  },
})
