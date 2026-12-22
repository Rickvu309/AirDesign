import { advise, BlockPropertyError, choice, filled, keysOf, list, text, counts, quote } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { columnFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"

const letters = ["A", "B", "C", "D", "E", "F"] as const
const rules = counts({ fewest: 3, most: 5, inputLimit: 20 })
const negative = /\b(?:not|except|never)\b/giu
const strongOrNegative = /\*\*[^*]+\*\*|__[^_]+__|\b(?:not|except|never)\b/giu

export const quizQuestion = defineBlock({
  name: "quiz-question",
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
        "quiz-question: give up to six alternatives; the letters run from A to F. Cut weak choices or split the assessment into separate questions.",
      )
    if (mode === "binary" ? alternatives.length !== 2 : alternatives.length < 2)
      throw new BlockPropertyError(
        "alternatives",
        mode === "binary"
          ? "quiz-question: give exactly two choices for a binary prompt."
          : "quiz-question: give at least two alternatives to choose between.",
      )
    const choices = alternatives.map((item) => item.trim().replace(/\s+/gu, " "))
    if (choices.includes(""))
      throw new BlockPropertyError("alternatives", "quiz-question: give each alternative its answer text.")
    if (mode !== "binary" && choices.length < rules.fewest)
      advise(
        "alternatives",
        "block-count",
        `two alternatives make an easy guess; a multiple choice question reads best with ${String(rules.fewest)} to ${String(rules.most)}. Add a plausible one, or set mode to binary.`,
      )
    if (choices.length > rules.most)
      advise(
        "alternatives",
        "block-count",
        `${String(choices.length)} alternatives are more than the ${String(rules.most)} a question reads well with. Cut weak choices, or split the assessment into separate questions.`,
      )
    choices.forEach((option, at) => {
      if (/\b(?:all|none) of the above\b/iu.test(option))
        advise(
          `alternatives.${String(at)}`,
          "block-form",
          `${quote(option)} depends on the other choices, so it tests elimination more than understanding. Give each alternative its own independent answer.`,
        )
    })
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
