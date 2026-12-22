import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const steps = [
  { name: "Grind", how: "Coarse, by the kilo" },
  { name: "Steep", how: "Twenty hours, cold" },
  { name: "Filter", how: "Two passes" },
  { name: "Bottle", how: "Chilled and sealed" },
]
const names = steps.map(({ name }) => name)
const progressWords = ["Done", "Current", "Upcoming"]

const look = (chart: ReturnType<typeof drawn>) =>
  names.map((name) => ({ fill: chart.fill(name), bold: chart.text(name).spans.some((span) => span.bold === true) }))

describe("the process flow block", () => {
  for (const variant of ["arrows", "chevron"])
    for (const focus of names)
      it(`gives the focus step emphasis and prints no progress words, with ${variant} and focus on ${focus}`, () => {
        const chart = drawn("process-flow", { steps, focus, variant })
        expect(chart.has("Step status")).toBe(false)
        expect(
          names.flatMap((name) => (chart.has(`${name} status`) ? [chart.text(`${name} status`).chars] : [])),
        ).toEqual([])
        const others = look(chart).filter((_, at) => names[at] !== focus)
        expect(new Set(others.map((each) => JSON.stringify(each))).size).toBe(1)
        expect(look(chart)[names.indexOf(focus)]).not.toEqual(others[0])
        expect(chart.problems()).toEqual([])
      })

  it("prints Done, Current and Upcoming only when current names the step the process is in now", () => {
    const chart = drawn("process-flow", { steps, focus: "", current: "Filter" })
    expect(names.map((name) => chart.text(`${name} status`).chars)).toEqual(["Done", "Done", "Current", "Upcoming"])
    expect(progressWords).toContain(chart.text("Grind status").chars)
    expect(chart.problems()).toEqual([])
  })

  it("refuses a current step that is not one of the steps", () => {
    expect(() => drawn("process-flow", { steps, current: "Brew" })).toThrow(/current/)
  })
})

it.each([
  [
    "two steps",
    { focus: "", steps: Array.from({ length: 2 }, (_, at) => ({ name: `Item ${String(at + 1)}`, how: "By hand" })) },
    { field: "steps", code: "block-count", note: /before and after/ },
  ],
  [
    "a seventh step",
    { focus: "", steps: Array.from({ length: 7 }, (_, at) => ({ name: `Item ${String(at + 1)}`, how: "By hand" })) },
    { field: "steps", code: "block-count", note: /7 steps are more than the 6/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("process-flow", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("process-flow", {}).notes).toEqual([])
  expect(
    notedDraw("process-flow", {
      focus: "",
      steps: Array.from({ length: 12 }, (_, at) => ({ name: `Dispatch ${String(at)}`, how: "By hand" })),
    }).refused,
  ).toMatch(/^box: /)
})
