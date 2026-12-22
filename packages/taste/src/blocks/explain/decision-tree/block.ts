import { pastMost, advise, BlockPropertyError, keysOf, text, counts, quote } from "../../../tree/index.js"
import { type Answer, answers } from "../../../tree-props.js"
import { type Child, type LayoutFrame, noPadding, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ split: 4, ranks: 5, outcomes: 16, deepest: 7 })

type Asked = { readonly kind: "question"; readonly said: string; readonly depth: number; readonly parent?: number }
type Ended = { readonly kind: "outcome"; readonly said: string; readonly depth: number; readonly parent: number }
type Placed = (Asked | Ended) & { readonly answer: string }

const refuse = (note: string): never => {
  throw new BlockPropertyError("answers", `decision-tree: ${note}`)
}

function placed(question: string, first: readonly Answer[]): readonly Placed[] {
  const all: Placed[] = []
  const split = (asked: string, given: readonly Answer[], at: number) => {
    if (given.length < 2)
      refuse(
        `${quote(asked)} has ${given.length === 0 ? "no answers" : "one answer"}; a question takes two or more to be a choice`,
      )
    pastMost("answers", given.length, rules.split, {
      things: `answers to ${quote(asked)}`,
      reads: "a question",
      fix: "Group the answers that lead the same way, or ask a second question.",
    })
    const said = given.map(({ answer }) => answer.trim())
    if (said.some((each) => each === "")) refuse(`label every answer to ${quote(asked)}, such as Yes or No`)
    const twice = said.find((each, k) => said.indexOf(each) !== k)
    if (twice !== undefined)
      refuse(`${quote(asked)} has the answer ${quote(twice)} twice; give each branch its own answer`)
    const depth = all[at]!.depth + 1
    for (const { answer, question: next = "", answers: more, outcome = "" } of given) {
      if (next.trim() !== "" && outcome.trim() !== "")
        refuse(
          `the answer ${quote(answer)} to ${quote(asked)} asks a question and ends in an outcome; give it one of them`,
        )
      if (next.trim() === "" && more !== undefined)
        refuse(`the answer ${quote(answer)} to ${quote(asked)} has answers but no question; say what it asks`)
      if (next.trim() === "" && outcome.trim() === "")
        refuse(`the answer ${quote(answer)} to ${quote(asked)} leads nowhere; give it an outcome or a next question`)
      if (next.trim() === "") {
        all.push({ kind: "outcome", said: outcome, depth, parent: at, answer })
        continue
      }
      all.push({ kind: "question", said: next, depth, parent: at, answer })
      split(next, more ?? [], all.length - 1)
    }
  }
  all.push({ kind: "question", said: question, depth: 0, answer: "" })
  split(question, first, 0)
  return all
}

export const decisionTree = defineBlock({
  name: "decision-tree",
  evidence: ["A proposed decision and its reasons", "Branches, choices or approvals between steps"],
  purpose: "Show how a choice is reached.",
  guidance:
    "Start from one question. Give each question two to four answers; each answer asks the next question or ends in an outcome. Keep to five questions deep and sixteen outcomes. Write questions with a set of answers (Yes or No, Over or under a figure) and outcomes as what happens.",
  layout: "graph",
  minimum: { w: "{sizing.decisionTree.minimum.w}" },
  props: {
    question: text("Will it hold customer data?"),
    answers: {
      ...answers(
        [
          {
            answer: "Yes",
            question: "Vendor has ISO 27001?",
            answers: [
              {
                answer: "Yes",
                question: "Data kept in the EU?",
                answers: [
                  {
                    answer: "Yes",
                    question: "Over €50k a year?",
                    answers: [
                      { answer: "Yes", outcome: "Board approval" },
                      { answer: "No", outcome: "Security review" },
                    ],
                  },
                  { answer: "No", outcome: "Legal review" },
                ],
              },
              {
                answer: "No",
                question: "ISO 27001 within 90 days?",
                answers: [
                  { answer: "Yes", outcome: "Trial licence" },
                  { answer: "No", outcome: "Refusal" },
                ],
              },
            ],
          },
          {
            answer: "No",
            question: "On the approved list?",
            answers: [
              { answer: "Yes", outcome: "Self-install" },
              {
                answer: "No",
                question: "Over €10k a year?",
                answers: [
                  {
                    answer: "Yes",
                    question: "Approved tool fits?",
                    answers: [
                      { answer: "Yes", outcome: "Approved tool" },
                      { answer: "No", outcome: "Purchase order" },
                    ],
                  },
                  { answer: "No", outcome: "Manager approval" },
                ],
              },
            ],
          },
        ],
        rules.deepest,
      ),
      type: answers([], rules.ranks).type,
    },
  },
  variants: [],
  forms: ["default", "compact"],
  build: ({ question, answers: first }, kit, form) => {
    if (question.trim() === "")
      throw new BlockPropertyError("question", "decision-tree: ask the first question the tree answers")
    const all = placed(question, first)
    const asked = all.filter(({ kind }) => kind === "question")
    const ended = all.filter(({ kind }) => kind === "outcome")
    if (asked.length === 1)
      advise(
        "answers",
        "block-form",
        "one question with its answers is one decision. Add the next question, or show it as a comparison or a flowchart step.",
      )
    const ranks = Math.max(...asked.map(({ depth }) => depth)) + 1
    const fix = "Split the tree at a question onto a second slide, or show the conditions and outcomes as a table."
    pastMost("answers", ranks, rules.ranks, { things: "questions in a row", reads: "a tree", fix })
    pastMost("answers", ended.length, rules.outcomes, { things: "outcomes", reads: "a tree", fix })
    const keys = keysOf(all.map(({ said }) => said))
    const nodes = all.flatMap((each, at): Child[] => [
      ...(each.kind === "question"
        ? []
        : Array.from({ length: ranks - each.depth }, (_, step): LayoutFrame => ({
            type: "frame",
            name: `${keys[at]!} via ${String(each.depth + step)}`,
            props: { sizing: { w: "hug", h: "hug" }, graph: { rank: each.depth + step } },
            children: [],
          }))),
      kit.part(
        "node",
        {
          name: keys[at]!,
          text: each.said,
          textPart: "label",
          size: "detail",
          tone: each.kind === "question" ? "quiet" : "light",
        },
        { sizing: { w: "fill", h: "hug" }, graph: { rank: each.kind === "outcome" ? ranks : each.depth } },
      ),
    ])
    const lines = all.flatMap((each, at) => {
      if (each.parent === undefined) return []
      const key = keys[at]!
      const stops =
        each.kind === "question"
          ? [key]
          : [...Array.from({ length: ranks - each.depth }, (_, step) => `${key} via ${String(each.depth + step)}`), key]
      return stops.map((stop, step) =>
        kit.part("branch", {
          name: step === 0 ? `${keys[each.parent!]!} to ${key}` : `${stops[step - 1]!} to ${stop}`,
          from: step === 0 ? keys[each.parent!]! : stops[step - 1]!,
          to: stop,
          label: step === 0 ? each.answer : "",
        }),
      )
    })
    const compact = form === "compact"
    const decisionShare = kit.number("{layout.region.decisionTree.decisionShare}")
    return {
      type: "frame",
      name: "Decision tree",
      props: {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "graph",
          direction: "right",
          arrange: "tree",
          ranks: [
            ...Array.from({ length: ranks }, () => ({ fr: decisionShare })),
            { fr: compact ? kit.number("{layout.region.decisionTree.outcomeShare}") : decisionShare },
          ],
          rankGap: compact ? "{space.300}" : "{space.500}",
          gap: "{space.100}",
          padding: noPadding,
        },
      },
      children: [...nodes, ...lines],
    }
  },
})
