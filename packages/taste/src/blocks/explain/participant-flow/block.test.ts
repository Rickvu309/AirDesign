import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"

const theme = styles[0]!.theme
const wide = formats[0]!
const deck = { theme, size: wide.size }

it("accounts for screened and randomised participants and keeps zeros visible", () => {
  const layers = layersOf("participant-flow", theme, wide)
  expect(layers.find(({ name }) => name === "Heading")?.chars).toBe("104 of 108 randomised participants were analysed")
  expect(layers.find(({ name }) => name === "Caption")?.chars).toBe(
    "Illustrative trial · Text reminders vs usual care · Participant counts through week 12",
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

it("keeps unrecorded screening visible and refuses an unspecified analysis exclusion", () => {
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
  expect(() => block("participant-flow", { arms }, deck)).toThrow(/arms.*specific reason.*data table/)
})
