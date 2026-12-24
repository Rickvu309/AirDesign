import { expect, test } from "vitest"
import { christmasAt, christmasEnds } from "./christmas.js"

const day = new Date(2026, 11, 25, 9).getTime()

test("Christmas shows until 1 January ends where the person is, whatever they chose", () => {
  const lastMoment = new Date(2027, 0, 1, 23, 59, 59, 999).getTime()
  expect(christmasEnds()).toBe(lastMoment + 1)
  expect(christmasAt(day, null, false)).toBe("on")
  expect(christmasAt(lastMoment, "on", false)).toBe("on")
  for (const kept of [null, "on", "off"]) expect(christmasAt(lastMoment + 1, kept, false)).toBe("over")
})

test("a person who turned it off keeps it off, and an automated browser sees it only when it asks", () => {
  expect(christmasAt(day, "off", false)).toBe("off")
  expect(christmasAt(day, null, true)).toBe("over")
  expect(christmasAt(day, "on", true)).toBe("on")
})
