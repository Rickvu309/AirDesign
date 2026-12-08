import { expect, it } from "vitest"
import { pillFit } from "./template-pill"

const widths = { full: 160, word: 96 }

it("keeps the whole pill when the line is clear", () => {
  expect(pillFit(500, [], widths)).toBe("full")
  expect(pillFit(500, [{ left: 900, right: 1000 }], widths)).toBe("full")
})

it("drops the access half before the pill comes within 12 px of a control", () => {
  expect(pillFit(500, [{ left: 0, right: 408 }], widths)).toBe("full")
  expect(pillFit(500, [{ left: 0, right: 409 }], widths)).toBe("word")
  expect(pillFit(500, [{ left: 580, right: 700 }], widths)).toBe("word")
})

it("hides the pill when even the word would touch a control", () => {
  expect(pillFit(500, [{ left: 0, right: 441 }], widths)).toBe("none")
  expect(pillFit(500, [{ left: 400, right: 600 }], widths)).toBe("none")
})
