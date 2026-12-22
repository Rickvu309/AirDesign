import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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

  it.each([
    ["no first question", { question: " " }, /ask the first question/],
    ["one answer", { answers: [refund.answers[0]] }, /two or more/],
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

  it("refuses by height a tree of sixty-four outcomes", () => {
    const four = (depth: number): object[] =>
      ["A", "B", "C", "D"].map((answer) =>
        depth === 0
          ? { answer, outcome: `Outcome ${answer}` }
          : { answer, question: `Question ${answer} ${String(depth)}?`, answers: four(depth - 1) },
      )
    expect(refused({ question: "First?", answers: four(2) })).toThrow(/px of height/)
  })
})

const asked = (deep: number): object[] =>
  deep === 1
    ? [
        { answer: "Yes", outcome: "Approved" },
        { answer: "No", outcome: "Refused" },
      ]
    : [
        { answer: "Yes", question: `Check ${String(deep)}?`, answers: asked(deep - 1) },
        { answer: "No", outcome: `Stop ${String(deep)}` },
      ]

it.each([
  [
    "one question",
    {
      question: "Which kind is it?",
      answers: Array.from({ length: 2 }, (_, at) => ({ answer: `Kind ${String(at)}`, outcome: `Desk ${String(at)}` })),
    },
    { field: "answers", code: "block-form", note: /one decision/ },
  ],
  [
    "five answers",
    {
      question: "Which kind is it?",
      answers: Array.from({ length: 5 }, (_, at) => ({ answer: `Kind ${String(at)}`, outcome: `Desk ${String(at)}` })),
    },
    { field: "answers", code: "block-count", note: /5 answers to "Which kind is it\?" are more than the 4/ },
  ],
  [
    "six questions in a row",
    { answers: asked(6) },
    { field: "answers", code: "block-count", note: /6 questions in a row are more than the 5 .* second slide/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("decision-tree", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("decision-tree", {}).notes).toEqual([])
  expect(
    notedDraw("decision-tree", {
      question: "Which kind is it?",
      answers: Array.from({ length: 20 }, (_, at) => ({ answer: `Kind ${String(at)}`, outcome: `Desk ${String(at)}` })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
