import { describe, expect, it } from "vitest"

import { drawnWith, noted } from "../../../testing/noted.js"

describe("the picture and text", () => {
  it("notes more than five points and draws them", () => {
    const points = (count: number) => Array.from({ length: count }, (_, at) => `The lamp is lit ${String(at + 1)}.`)
    expect(noted("picture-and-text", { points: points(5) })).toEqual(drawnWith())
    for (const count of [6, 10])
      expect(noted("picture-and-text", { points: points(count) })).toEqual(
        drawnWith(["points", "block-count", `${String(count)} points`]),
      )
  })
})
