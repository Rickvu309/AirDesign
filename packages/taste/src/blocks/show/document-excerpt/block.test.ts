import { describe, expect, it } from "vitest"

import { drawnWith, noted } from "../../../testing/noted.js"
import { refusal } from "../../../testing/refusal.js"

const passages = (count: number, words = "attained to the Age of twenty five Years") =>
  Array.from({ length: count }, (_, at) => ({
    text: `${words} ${String(at + 1)}`,
    left: 0.1,
    right: 0.9,
    top: 0.1 + at * 0.13,
    bottom: 0.18 + at * 0.13,
  }))

describe("the document excerpt", () => {
  it("notes more than two passages and draws them", () => {
    expect(noted("document-excerpt", { passages: passages(2) })).toEqual(drawnWith())
    for (const count of [3, 6])
      expect(noted("document-excerpt", { passages: passages(count), picture: "a".repeat(64) })).toEqual(
        drawnWith(["passages", "block-count", `${String(count)} passages`]),
      )
  })

  it("refuses no passage and passages taller than the block", () => {
    expect(refusal("document-excerpt", { passages: [] })).toMatchObject({ field: "passages" })
    expect(refusal("document-excerpt", { passages: passages(6, "word ".repeat(60)) }).field).toBe("box")
  })
})
