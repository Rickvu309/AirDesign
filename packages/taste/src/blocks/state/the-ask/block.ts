import { advise, BlockPropertyError, items, text, keysOf, counts } from "../../../tree/index.js"
import { type Child, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ most: 3, listed: 6 })

const terms = /\b(valuation|pre-money|post-money|premoney|postmoney|term sheet|liquidation preference|equity stake)\b/i

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `the-ask: ${note}`)
}

export const theAsk = defineBlock({
  name: "the-ask",
  evidence: ["A funding request, costs or expected returns"],
  purpose: "Ask for a sum, a decision or an action.",
  guidance:
    "For a funding ask, give the amount as the figure and say in the ask what it pays for and over what period; give two or three uses, each with its share of the amount, or none when one use fits in the ask. For a decision, leave the figure empty and name what is approved. For an amount not yet set, write a placeholder figure such as $XM. Leave valuation and terms for their own slide.",
  layout: "sequence",
  minimum: { w: "{sizing.theAsk.minimum.w}" },
  props: {
    figure: text("$14M", "the amount asked for, or empty for a decision"),
    ask: text("to open 40 stores in Belgium, the Netherlands and Luxembourg over 18 months"),
    uses: items(
      ["amount", "use"],
      [
        { amount: "$8.4M", use: "Fit out 40 stores at $210K each" },
        { amount: "$3.6M", use: "Fund stock and wages for three months" },
        { amount: "$2.0M", use: "Launch marketing in three countries" },
      ],
      { min: 0, max: rules.listed },
      [],
      "Two or three read best",
    ),
  },
  variants: [],
  build: ({ figure, ask, uses }, kit) => {
    if (ask.trim() === "") refuse("ask", "say in one sentence what the audience is asked for and what it pays for")
    const said = [figure, ask, ...uses.flatMap(({ amount, use }) => [amount, use])].join(" ")
    if (terms.test(said))
      advise(
        "ask",
        "block-form",
        "the ask names a valuation or deal terms, and it reads best without them. Put them on their own terms slide or in the appendix.",
      )
    if (uses.length === 1)
      advise(
        "uses",
        "block-count",
        "one use makes a thin breakdown. Fold it into the ask sentence and leave uses empty, or give two or three.",
      )
    if (uses.length > rules.most)
      advise(
        "uses",
        "block-count",
        `${String(uses.length)} uses are more than the ${String(rules.most)} an ask reads well with. Group the smaller ones.`,
      )
    const unnamed = uses.findIndex(({ use }) => use.trim() === "")
    if (unnamed !== -1) refuse("uses", `say what use ${String(unnamed + 1)} pays for or leads to`)
    const priced = uses.filter(({ amount }) => amount.trim() !== "").length
    if (priced !== 0 && priced !== uses.length)
      advise(
        "uses",
        "block-form",
        "some uses have an amount and some do not, so the breakdown looks unfinished. Give every use its amount, or none.",
      )
    const decision = figure.trim() === ""
    const keys = keysOf(uses.map(({ use }) => use))
    const headline: Child[] = decision
      ? [kit.part("header", { name: "Ask", text: ask, size: "large", lastWords: "together" })]
      : [
          kit.part("big-number", { name: "Figure", text: figure }),
          kit.part("header", { name: "Ask", text: ask, lastWords: "together" }),
        ]
    const used: Child[] =
      uses.length === 0
        ? []
        : [
            rowFrame(
              "Uses",
              { sizing: { w: "fill", h: "hug" }, gap: "{gap.section}" },
              uses.map(({ amount, use }, at) =>
                kit.part(
                  "rule",
                  { name: `Use: ${keys[at]!}` },
                  {
                    sizing: { w: "fill", h: "hug" },
                    layout: {
                      mode: "column",
                      gap: "{gap.related}",
                      padding: { t: "{inset.card}", r: 0, b: 0, l: 0 },
                      align: "top-left",
                    },
                    children: [
                      ...(amount.trim() === ""
                        ? []
                        : [
                            kit.part("value-label", {
                              name: "Amount",
                              text: amount,
                              side: "none",
                              size: "large",
                              emphasis: "emphasised",
                            }),
                          ]),
                      kit.part("list-item", { name: "Pays for", text: use, size: "small" }),
                    ],
                  },
                ),
              ),
            ),
          ]
    return columnFrame(
      "The ask",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.section}" },
      [columnFrame("Headline", { sizing: { w: "fill", h: "hug" }, gap: "{space.100}" }, headline), ...used],
    )
  },
})
