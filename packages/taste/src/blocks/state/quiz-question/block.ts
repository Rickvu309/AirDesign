import { BlockPropertyError, choice, filled, keysOf, list, text, counts } from "../../../block-props.js"
import { defineBlock } from "../../define-block.js"
import { columnFrame, noPadding, originBox, rowFrame } from "../../../block-tree.js"

const letters = ["A", "B", "C", "D", "E"] as const
const rules = counts({ fewest: 3, inputLimit: 20 })
const negative = /\b(?:not|except|never)\b/giu
const strongOrNegative = /\*\*[^*]+\*\*|__[^_]+__|\b(?:not|except|never)\b/giu

export const quizQuestion = defineBlock({
  name: "quiz-question",
  need: "state",
  evidence: ["Terms to introduce or a question that checks understanding"],
  purpose: "Check understanding with one question and a short set of answer choices.",
  guidance:
    "Put the full problem and shared wording in the stem. Give three to five independent alternatives of similar length and emphasis, each matching the stem's grammar. Put numbers, dates and other ordered choices in natural order. Use binary for exactly two choices such as true and false. Leave answerKey empty for the prompt, or give its letter to show the correct answer.",
  layout: "sequence",
  minimum: { w: "{sizing.quizQuestion.minimum.w}", h: "{sizing.quizQuestion.minimum.h}" },
  advice:
    "Move repeated words into the stem. Shorten the alternatives or split the assessment into separate questions.",
  props: {
    stem: filled("After a 20% discount, a jacket costs $80. What was its original price?"),
    alternatives: list(text(""), ["$64", "$96", "$100", "$120"], rules.inputLimit),
    mode: choice(["multiple choice", "binary"], "multiple choice"),
    answerKey: choice(["", ...letters], ""),
  },
  variants: [],
  build: ({ stem, alternatives, mode, answerKey }, kit) => {
    if (alternatives.length > letters.length)
      throw new BlockPropertyError(
        "alternatives",
        "quiz-question: give up to five alternatives. Cut weak choices or split the assessment into separate questions.",
      )
    if (mode === "binary" ? alternatives.length !== 2 : alternatives.length < rules.fewest)
      throw new BlockPropertyError(
        "alternatives",
        mode === "binary"
          ? "quiz-question: give exactly two choices for a binary prompt."
          : "quiz-question: give at least three plausible alternatives.",
      )
    const choices = alternatives.map((item) => item.trim().replace(/\s+/gu, " "))
    if (choices.some((item) => item === "" || /\b(?:all|none) of the above\b/iu.test(item)))
      throw new BlockPropertyError(
        "alternatives",
        "quiz-question: give each alternative its own independent answer text.",
      )
    if (new Set(choices.map((option) => option.toLowerCase())).size !== choices.length)
      throw new BlockPropertyError("alternatives", "quiz-question: give each alternative a different answer.")
    if (answerKey !== "" && letters.indexOf(answerKey) >= choices.length)
      throw new BlockPropertyError(
        "answerKey",
        "quiz-question: give the letter of an existing choice, or leave it empty to show the prompt.",
      )

    const keys = keysOf(choices)
    return columnFrame(
      "Quiz question",
      {
        box: originBox("{layout.region.quizQuestion.w}", "{layout.region.quizQuestion.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.group}",
      },
      [
        kit.part("header", {
          name: "Stem",
          text: stem.replace(strongOrNegative, (word) =>
            /^\p{L}/u.test(word) ? `**${word.toUpperCase()}**` : word.replace(negative, (each) => each.toUpperCase()),
          ),
          lastWords: "together",
        }),
        columnFrame(
          "Alternatives",
          { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" },
          choices.map((option, at) => {
            const letter = letters[at]!
            return rowFrame(`Choice: ${keys[at]!}`, { sizing: { w: "fill", h: "hug" }, gap: "{space.075}" }, [
              kit.part(
                "marker-number",
                { name: "Letter", letter, emphasis: "muted", treatment: "letter" },
                {
                  box: originBox("{sizing.quizQuestion.marker}", 0),
                  sizing: { w: "fixed", h: "hug" },
                },
              ),
              kit.part("list-item", { name: "Option", text: option, size: "minor", presentation: "plain" }),
              ...(answerKey === letter
                ? [
                    {
                      type: "frame" as const,
                      name: "Answer key",
                      props: {
                        sizing: { w: "hug" as const, h: "hug" as const },
                        layout: {
                          mode: "row" as const,
                          gap: "{gap.related}" as const,
                          padding: noPadding,
                          align: "center-left" as const,
                        },
                      },
                      children: [
                        kit.part("tick-box", { name: "Tick", state: "done" }),
                        kit.part("label", {
                          name: "Correct answer",
                          text: "Correct answer",
                          fit: "hug",
                          size: "caption",
                        }),
                      ],
                    },
                  ]
                : []),
            ])
          }),
        ),
      ],
    )
  },
})
