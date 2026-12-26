import { Box3, Matrix4, Vector3 } from "three"
import { describe, expect, it } from "vitest"
import type { Eye } from "../pose/eye.js"
import { details } from "./detail.js"

const eye: Eye = {
  at: new Vector3(0, 0, 5),
  look: new Vector3(),
  up: new Vector3(0, 1, 0),
  degrees: 23,
  focus: 5,
  step: 1,
  lens: 1,
}
const box = new Box3(new Vector3(-0.5, -0.6, -0.2), new Vector3(0.5, 0.6, 0.2))
const large = { width: 1920, height: 1080 }
const at = (z: number) => new Matrix4().makeTranslation(0, 0, z)

describe("how finely a copy is drawn", () => {
  it("follows its size in the picture", () => {
    const detail = details()
    detail.begin({ when: "alone" }, eye, large)
    const levels = [0, -10, -30, -80, -300].map((z, index) => detail.of(0, index, 50, at(z), box))
    expect(levels[0]).toBe(0)
    expect(levels.at(-1)).toBe(6)
    expect(levels).toEqual([...levels].sort((a, b) => a - b))
    detail.begin({ when: "alone" }, eye, { width: 480, height: 270 })
    expect(detail.of(0, 0, 5, at(0), box)).toBeGreaterThan(0)
  })

  it("stays the same from the start to the end of one frame, so blur joins the right copies", () => {
    const detail = details()
    detail.begin({ when: "open" }, eye, large)
    const first = detail.of(0, 3, 5, at(-10), box)
    detail.begin({ when: "close" }, eye, large)
    expect(detail.of(0, 3, 5, at(-300), box)).toBe(first)
    detail.begin({ when: "open" }, eye, large)
    expect(detail.of(0, 3, 5, at(-300), box)).not.toBe(first)
  })

  it("spends little on a copy that can't be seen, and less on each when there are thousands", () => {
    const detail = details()
    detail.begin({ when: "alone" }, eye, large)
    expect(detail.of(0, 0, 5, at(9), box)).toBeGreaterThanOrEqual(5)
    expect(detail.of(0, 1, 5, new Matrix4().makeTranslation(9, 0, 0), box)).toBeGreaterThanOrEqual(5)
    expect(detail.of(0, 2, 5, new Matrix4().makeTranslation(1.9, 0, 0), box)).toBe(0)
    expect(detail.of(0, 3, 20000, at(-30), box)).toBeGreaterThan(detail.of(0, 4, 300, at(-30), box))
  })

  it("draws a copy that fills the picture just as finely when thousands will follow it", () => {
    const detail = details()
    for (const height of [270, 360, 720, 1080]) {
      detail.begin({ when: "alone" }, eye, { width: (height * 16) / 9, height })
      const levels = [300, 2000, 8161, 20000].map((among, index) => detail.of(0, index, among, at(0), box))
      expect(new Set(levels).size).toBe(1)
    }
  })
})
