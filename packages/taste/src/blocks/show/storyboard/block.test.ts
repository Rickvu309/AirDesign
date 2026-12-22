import { describe, expect, it } from "vitest"

import { drawnWith, noted } from "../../../testing/noted.js"
import { refusal } from "../../../testing/refusal.js"

const scenes = (count: number) => Array.from({ length: count }, (_, at) => ({ caption: `Step ${String(at + 1)}` }))

describe("the storyboard", () => {
  it("notes one scene, more than six and a caption of three points, and draws them", () => {
    expect(noted("storyboard", { scenes: scenes(6) })).toEqual(drawnWith())
    expect(noted("storyboard", { scenes: scenes(1) })).toEqual(drawnWith(["scenes", "block-count", "one scene"]))
    for (const count of [7, 9, 12])
      expect(noted("storyboard", { scenes: scenes(count) })).toEqual(
        drawnWith(["scenes", "block-count", `${String(count)} scenes`]),
      )
    expect(noted("storyboard", { scenes: [...scenes(1), { caption: "One\nTwo\nThree" }] })).toEqual(
      drawnWith(["scenes.1.caption", "block-words", "3 points"]),
    )
  })

  it("refuses a scene with no caption", () => {
    expect(refusal("storyboard", { scenes: [...scenes(1), {}] }).message).toMatch(/scene 2 a short caption/)
  })
})
