import { describe, expect, it } from "vitest"
import { places } from "./ad-places"
import { boardLayout, boardWidth, cameraFor, type Box } from "./board-layout"

const first = { key: "first", place: "first" as const, size: { w: 1080, h: 1080 } }
const tiles = places.map(({ id, size }) => ({ key: id, place: id, size }))
const apart = (one: Box, other: Box) =>
  one.x + one.w <= other.x || other.x + other.w <= one.x || one.y + one.h <= other.y || other.y + other.h <= one.y

describe("boardLayout", () => {
  it("gives every size its own shape, apart from the others and inside the board", () => {
    const { boxes, size } = boardLayout([first, ...tiles])
    expect(boxes.size).toBe(11)
    for (const { key, size: shape } of [first, ...tiles]) {
      const box = boxes.get(key)!
      expect(box.w / box.h).toBeCloseTo(shape.w / shape.h, 6)
      expect(box.x + box.w).toBeLessThanOrEqual(size.w + 1e-6)
      expect(box.y + box.h).toBeLessThanOrEqual(size.h + 1e-6)
    }
    const all = [...boxes.values()]
    expect(all.every((box, at) => all.slice(at + 1).every((other) => apart(box, other)))).toBe(true)
    expect(size.w).toBeLessThanOrEqual(boardWidth + 1e-6)
  })

  it("adds rows for sizes it has no place for", () => {
    const others = Array.from({ length: 5 }, (_, at) => ({
      key: String(at),
      place: undefined,
      size: { w: 900, h: 700 + at },
    }))
    const { boxes } = boardLayout([first, ...others])
    expect(new Set([...boxes.values()].map(({ y }) => y)).size).toBe(3)
  })
})

describe("cameraFor", () => {
  it("fits its target in the room, centred, with space at the foot", () => {
    const target = { x: 200, y: 100, w: 400, h: 200 }
    const { scale, x, y } = cameraFor({ w: 872, h: 900 }, target, { side: 36, foot: 72 })
    expect(scale).toBeCloseTo(2)
    expect(x + target.x * scale).toBeCloseTo(36)
    expect(y + (target.y + target.h / 2) * scale).toBeCloseTo(36 + (900 - 36 - 72) / 2)
  })
})
