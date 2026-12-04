import { BlockPropertyError, type Item, items, keysOf, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { tableRow } from "./table.js"

const rules = counts({ fewest: 2, most: 5, answerWords: 30 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const

type Pair = Item<"question" | "answer">

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length

const refuse = (note: string): never => {
  throw new BlockPropertyError("questions", `questions-and-answers: ${note}`)
}

function checked(pairs: readonly Pair[]): readonly Pair[] {
  if (pairs.length < rules.fewest || pairs.length > rules.most)
    refuse(
      `give two to five questions, not ${String(pairs.length)}. ${pairs.length < rules.fewest ? "One question on its own belongs in the question block." : "Split them by topic across slides, or move the rest to an appendix."}`,
    )
  pairs.forEach(({ question, answer }, at) => {
    const n = String(at + 1)
    if (!question.trim().endsWith("?"))
      refuse(`question ${n} must be a question the audience would ask, ending with a question mark`)
    if (answer.trim() === "")
      refuse(`question ${n} has no answer yet. An open question belongs in the question block or in decisions-needed.`)
    if (wordsIn(answer) > rules.answerWords)
      refuse(
        `answer ${n} runs past two lines. Open with the answer and its one reason, and move the rest to the speaker notes or an appendix.`,
      )
  })
  return pairs
}

export const questionsAndAnswers = defineBlock({
  name: "questions-and-answers",
  need: "state",
  purpose: "Answer the questions the audience will ask.",
  guidance:
    'Give two to five questions on one topic, each in the audience\'s own words, with its answer beside it. Open each answer with the answer itself, such as yes, no, a number or a short claim, then at most one reason, in two lines or fewer. Name the topic, or leave topic "" where the slide title names it. An open question belongs in the question block or decisions-needed; ideas written as made-up questions belong in text-columns or a list.',
  layout: "grid",
  minimum: { w: "{sizing.questionsAndAnswers.minimum.w}" },
  props: {
    topic: text(
      "Moving support to Porto: what the team will ask",
      'the topic the questions share, or "" where the slide title names it',
    ),
    questions: items(
      ["question", "answer"],
      [
        {
          question: "Will anyone lose their role?",
          answer: "No. All 140 agents keep their roles, at home or in Porto.",
        },
        {
          question: "When does the move happen?",
          answer: "In two waves: billing in March, then technical support in June.",
        },
        { question: "Who pays to relocate?", answer: "We do, up to €8,000 a person plus three months' rent." },
        {
          question: "What happens to waiting times?",
          answer: "They should fall from 6 hours to 2, because every shift is fully staffed.",
        },
      ],
      { min: 1, max: 12 },
    ),
  },
  variants: [],
  build: ({ topic, questions }, kit) => {
    const keys = keysOf(checked(questions).map(({ question }) => question))
    const cell = (col: number, children: readonly Child[], name: string): Child => ({
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        cell: { row: 0, col },
        layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
      },
      children,
    })
    const pairs = questions.map(({ question, answer }, at) => {
      const key = keys[at]!
      return tableRow(
        kit,
        `Pair: ${key}`,
        [
          cell(
            0,
            [
              kit.part("label", {
                name: `Question: ${key}`,
                text: question.trim(),
                size: "subheading",
                lastWords: "together",
              }),
            ],
            `Asked: ${key}`,
          ),
          cell(1, [kit.part("note", { name: `Answer: ${key}`, text: answer.trim() })], `Answered: ${key}`),
        ],
        {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "grid",
            columns: [
              { fr: "{layout.region.questionsAndAnswers.questionShare}" },
              { fr: "{layout.region.questionsAndAnswers.answerShare}" },
            ],
            rows: ["hug"],
            gap: "{gap.related}",
            padding: flat,
          },
        },
        "space",
      )
    })
    return {
      type: "frame",
      name: "Questions and answers",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.section}", padding: flat, align: "top-left" },
      },
      children: [
        ...(topic.trim() === "" ? [] : [kit.part("header", { name: "Topic", text: topic.trim(), size: "small" })]),
        {
          type: "frame",
          name: "Pairs",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: "{gap.section}", padding: flat, align: "top-left" },
          },
          children: pairs,
        },
      ],
    }
  },
})
