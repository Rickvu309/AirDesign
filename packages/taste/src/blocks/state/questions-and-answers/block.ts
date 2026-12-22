import { advise, BlockPropertyError, type Item, items, keysOf, text, counts } from "../../../tree/index.js"
import { type Child, columnFrame, noPadding, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { tableRow } from "../../../families/tables/index.js"

const rules = counts({ fewest: 2, most: 5, answerWords: 30 })
type Pair = Item<"question" | "answer">

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length

const refuse = (note: string): never => {
  throw new BlockPropertyError("questions", `questions-and-answers: ${note}`)
}

function checked(pairs: readonly Pair[]): readonly Pair[] {
  if (pairs.length < rules.fewest)
    advise(
      "questions",
      "block-count",
      `one question makes a thin block; it reads best with ${String(rules.fewest)} to ${String(rules.most)}. Put one question on its own in the question block.`,
    )
  if (pairs.length > rules.most)
    advise(
      "questions",
      "block-count",
      `${String(pairs.length)} questions are more than the ${String(rules.most)} a slide reads well with. Split them by topic across slides, or move the rest to an appendix.`,
    )
  pairs.forEach(({ question, answer }, at) => {
    const n = String(at + 1)
    if (question.trim() === "") refuse(`write question ${n}, as the audience would ask it`)
    if (!question.trim().endsWith("?"))
      advise(
        `questions.${String(at)}.question`,
        "block-form",
        `question ${n} does not end with a question mark. Ask it as the audience would, or put headed ideas in text-columns or a list.`,
      )
    if (answer.trim() === "")
      refuse(`question ${n} has no answer yet. An open question belongs in the question block or in decisions-needed.`)
    if (wordsIn(answer) > rules.answerWords)
      advise(
        `questions.${String(at)}.answer`,
        "block-words",
        `answer ${n} has ${String(wordsIn(answer))} words, and one reads best at ${String(rules.answerWords)} or fewer. Open with the answer and its one reason, and move the rest to the presenter notes or an appendix.`,
      )
  })
  return pairs
}

export const questionsAndAnswers = defineBlock({
  name: "questions-and-answers",
  evidence: ["Meeting topics, timing or questions"],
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
    const cell = (col: number, children: readonly Child[], name: string): Child =>
      columnFrame(name, { sizing: { w: "fill", h: "hug" }, cell: { row: 0, col } }, children)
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
            padding: noPadding,
          },
        },
        "space",
      )
    })
    return columnFrame(
      "Questions and answers",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.section}" },
      [
        ...(topic.trim() === "" ? [] : [kit.part("header", { name: "Topic", text: topic.trim(), size: "small" })]),
        columnFrame("Pairs", { sizing: { w: "fill", h: "hug" }, gap: "{gap.section}" }, pairs),
      ],
    )
  },
})
