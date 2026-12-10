import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object) {
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("decision-tree", props, { theme, size })] }],
  })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      boxes.set(doom.propOf(stored, "name") ?? "", box)
      nodes.set(doom.propOf(stored, "name") ?? "", stored)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name)!,
    label: (name: string) => doom.propOf(nodes.get(name), "text")?.chars,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const refund = {
  question: "Is the item faulty?",
  answers: [
    {
      answer: "Yes",
      question: "Bought within 30 days?",
      answers: [
        { answer: "Yes", outcome: "Full refund" },
        { answer: "No", outcome: "Free repair" },
      ],
    },
    { answer: "No", outcome: "Store credit" },
  ],
}

describe("decision-tree", () => {
  it("grows right from one question and sets every outcome in one column at the right", () => {
    const tree = drawn(refund)
    const outcomes = ["Full refund", "Free repair", "Store credit"].map((name) => tree.box(name))
    expect(new Set(outcomes.map(({ x }) => x)).size).toBe(1)
    expect(tree.box("Is the item faulty?").x).toBeLessThan(tree.box("Bought within 30 days?").x)
    expect(tree.box("Bought within 30 days?").x).toBeLessThan(outcomes[0]!.x)
    expect(tree.problems()).toEqual([])
  })

  it("labels each branch with its answer and keeps the answers in the order given", () => {
    const tree = drawn(refund)
    expect(tree.label("Is the item faulty? to Bought within 30 days?")).toBe("Yes")
    expect(tree.label("Is the item faulty? to Store credit")).toBe("No")
    expect(tree.label("Store credit via 1 to Store credit")).toBeUndefined()
    expect(tree.box("Full refund").y).toBeLessThan(tree.box("Free repair").y)
    expect(tree.box("Free repair").y).toBeLessThan(tree.box("Store credit").y)
  })

  it("refuses an answer with no outcome and no next question, naming the answer", () => {
    expect(() => drawn({ ...refund, answers: [refund.answers[0], { answer: "No" }] })).toThrow(
      /the answer "No" to ".*" leads nowhere; give it an outcome or a next question/u,
    )
  })

  it("draws its default tree without a problem", () => {
    expect(drawn({}).problems()).toEqual([])
  })

  const refused = (props: object) => () => block("decision-tree", props, { theme, size })
  const outcome = (name: string) => ({ answer: name, outcome: name })

  it.each([
    ["no first question", { question: " " }, /ask the first question/],
    ["one question", { answers: [outcome("Yes"), outcome("No")] }, /comparison, or a flowchart step/],
    ["one answer", { answers: [refund.answers[0]] }, /2 to 4/],
    [
      "five answers",
      { answers: ["A", "B", "C", "D", "E"].map((each) => ({ ...refund.answers[0], answer: each })) },
      /2 to 4/,
    ],
    ["an unlabelled answer", { answers: [refund.answers[0], { answer: "", outcome: "Store credit" }] }, /label every/],
    ["an answer given twice", { answers: [refund.answers[0], { ...refund.answers[1], answer: "Yes" }] }, /"Yes" twice/],
    [
      "a question and an outcome on one answer",
      { answers: [refund.answers[0], { ...refund.answers[0], answer: "No", outcome: "Store credit" }] },
      /give it one of them/,
    ],
    [
      "answers with no question",
      { answers: [refund.answers[0], { answer: "No", answers: refund.answers[0]!.answers }] },
      /say what it asks/,
    ],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused({ ...refund, ...props })).toThrow(note)
  })

  it("refuses more than sixteen outcomes, sending the rest to a second slide or a table", () => {
    const four = (depth: number): object[] =>
      ["A", "B", "C", "D"].map((answer) =>
        depth === 0
          ? { answer, outcome: `Outcome ${answer}` }
          : { answer, question: `Question ${answer} ${String(depth)}?`, answers: four(depth - 1) },
      )
    expect(refused({ question: "First?", answers: four(2) })).toThrow(/second slide, or show the conditions/)
  })
})
