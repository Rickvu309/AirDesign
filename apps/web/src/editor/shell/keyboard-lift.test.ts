import { expect, it } from "vitest"
import { keyboardLift } from "./keyboard-lift"

const seen = { top: 0, bottom: 400 }

it("leaves a text box alone when it already shows above the keyboard", () => {
  expect(keyboardLift({ top: 100, bottom: 200 }, seen)).toBe(0)
})

it("lifts a text box the keyboard covers until its bottom clears the keyboard", () => {
  expect(keyboardLift({ top: 500, bottom: 560 }, seen)).toBe(560 - 400 + 16)
})

it("lifts a box taller than the room only until its top reaches the top", () => {
  expect(keyboardLift({ top: 300, bottom: 900 }, seen)).toBe(300 - 16)
})

it("brings back a box that sits above the visible room", () => {
  expect(keyboardLift({ top: -80, bottom: -20 }, seen)).toBe(-80 - 16)
})
