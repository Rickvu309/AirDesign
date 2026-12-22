import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const theme = styles[0]!.theme
const wide = formats[0]!
const deck = { theme, size: wide.size }

it("accounts for screened and randomised participants and keeps zeros visible", () => {
  const layers = layersOf("participant-flow", theme, wide)
  expect(layers.find(({ name }) => name === "Heading")?.chars).toBe("104 of 108 randomised participants were analysed")
  expect(layers.find(({ name }) => name === "Caption")?.chars).toBe(
    "Illustrative trial: text reminders vs usual care, with participant counts to week 12",
  )
  expect(layers.find(({ name }) => name === "Eligibility")?.chars).toBe("Assessed for eligibility (n = 128)")
  expect(layers.find(({ name }) => name === "Randomisation")?.chars).toBe("Randomised (n = 108)")
  expect(layers.find(({ name }) => name === "Analysis: Text reminders")?.chars).toContain("Analysed (n = 51)")
  expect(layers.find(({ name }) => name === "Phase: Primary analysis")?.chars).toBe("Primary\nanalysis")
  expect(layers.find(({ name }) => name === "Allocation: Usual care")?.chars).toContain("Did not receive (n = 0)")
  expect(layers.filter(({ name }) => name.startsWith("Phase: "))).toHaveLength(4)
})

it("refuses a total that disagrees with the arm and exclusion counts", () => {
  expect(() => block("participant-flow", { assessed: "127" }, deck)).toThrow(/assessed.*128/)
})

it("keeps unrecorded screening visible and notes an unspecified analysis exclusion", () => {
  const shown = block("participant-flow", { assessed: "not recorded" }, deck)
  expect(JSON.stringify(shown)).toContain("Assessed for eligibility (not recorded)")
  const arms = [
    {
      name: "Text reminders",
      allocated: "54",
      received: "54",
      completed: "54",
      notReceived: "",
      discontinued: "0",
      followed: "53",
      lost: "1",
      lossReasons: "1 Moved away",
      analysed: "53",
      analysisReasons: "1 Protocol deviation",
    },
    {
      name: "Usual care",
      allocated: "54",
      received: "54",
      completed: "54",
      notReceived: "",
      discontinued: "0",
      followed: "54",
      lost: "0",
      lossReasons: "",
      analysed: "54",
      analysisReasons: "",
    },
  ]
  const vague = notedDraw("participant-flow", { arms, assessed: "not recorded" })
  expect(vague).toMatchObject({ refused: undefined, problems: [] })
  expect(vague.notes).toEqual([
    { field: "arms", code: "block-words", note: expect.stringContaining("specific reason") },
  ])
})

const trial = (arms: number, exclusions: number, reasons = 0) => ({
  assessed: "not recorded",
  exclusions: Array.from({ length: exclusions }, (_, at) => ({ reason: `Reason ${String(at + 1)}`, count: "1" })),
  arms: Array.from({ length: arms }, (_, at) => ({
    name: `Arm ${String(at + 1)}`,
    allocated: "10",
    received: "10",
    completed: "10",
    notReceived: "",
    discontinued: "0",
    followed: String(10 - reasons),
    lost: String(reasons),
    lossReasons: Array.from({ length: reasons }, (_, reason) => `1 Cause ${String(reason + 1)}`).join("\n"),
    analysed: "10",
    analysisReasons: "",
  })),
})

it("draws a fourth arm, exclusion and a third reason with a note, and refuses six arms in px", () => {
  expect(notedDraw("participant-flow", {}).notes).toEqual([])
  for (const [props, field, note] of [
    [trial(4, 1), "arms", "4 arms"],
    [trial(2, 4), "exclusions", "4 exclusion reasons"],
    [trial(2, 1, 3), "arms", "3 reasons"],
  ] as const) {
    const drawn = notedDraw("participant-flow", props)
    expect(drawn, note).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toContainEqual({ field, code: "block-count", note: expect.stringContaining(note) })
  }
  expect(notedDraw("participant-flow", trial(6, 1)).refused).toMatch(/^box: .*px of height/)
})
