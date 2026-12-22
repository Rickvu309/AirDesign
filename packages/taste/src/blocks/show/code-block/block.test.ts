import { describe, expect, it } from "vitest"

import { drawnWith, noted } from "../../../testing/noted.js"
import { refusal } from "../../../testing/refusal.js"

const code = (lines: number) => Array.from({ length: lines }, (_, at) => `step(${String(at + 1)});`).join("\n")

describe("the code block", () => {
  it("notes a long listing and more than two notes, and draws them", () => {
    expect(noted("code-block", {})).toEqual(drawnWith())
    expect(noted("code-block", { code: code(14), notes: [] })).toEqual(drawnWith(["code", "block-count", "14 lines"]))
    const notes = ["1", "3", "5"].map((line) => ({ line, text: "Run this step." }))
    expect(noted("code-block", { code: code(6), notes })).toEqual(drawnWith(["notes", "block-count", "3 notes"]))
  })

  it("notes a line past eighty characters, which draws in a wider box", () => {
    expect(refusal("code-block", { code: "x".repeat(81), notes: [] })).toMatchObject({
      field: "box",
      message: expect.stringMatching(/a box at least \d+ px wide/),
    })
  })

  it("refuses a listing taller than the body, a note on no line and two notes on one line", () => {
    expect(refusal("code-block", { code: code(20), notes: [] }).field).toBe("box")
    expect(refusal("code-block", { notes: [{ line: "99", text: "No such line." }] }).message).toMatch(/visible line/)
    const twice = [1, 2].map(() => ({ line: "3", text: "Keep ready jobs." }))
    expect(refusal("code-block", { notes: twice }).message).toMatch(/one explanation/)
  })
})
