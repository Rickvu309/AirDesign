import { describe, expect, it } from "vitest"
import { radians } from "../pose/numbers.js"
import { standingOf } from "./standing.js"

const [width, height] = [160, 120]
type Inside = (x: number, y: number) => boolean

function pictured(inside: Inside, behind = 90) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let at = 0; at < width * height; at++) {
    const is = inside(at % width, Math.floor(at / width))
    data.set(is ? [200, 120, 60, 255] : [behind, behind, behind, 0], at * 4)
  }
  return { data, width, height }
}

const read = (inside: Inside, behind?: number) => {
  const cut = pictured(inside, behind)
  return standingOf(cut, cut)
}

const slab =
  (degrees: number): Inside =>
  (x, y) => {
    const [sin, cos] = [Math.sin(degrees * radians), Math.cos(degrees * radians)]
    const [u, v] = [(x - 80) * cos + (y - 60) * sin, (y - 60) * cos - (x - 80) * sin]
    return Math.abs(u) < 36 && Math.abs(v) < 14
  }

describe("how a cut-out thing stands", () => {
  it("rolls when it is round, and then keeps its shape", () => {
    const ball = read((x, y) => Math.hypot(x - 80, y - 60) < 30)
    expect(ball.rolls).toBe(true)
    expect(Math.max(...ball.base)).toBe(0)
    expect(read(slab(0)).rolls).toBe(false)
  })

  it("comes to rest on its widest side when it was photographed at a slant", () => {
    expect(read(slab(6)).lean).toBe(0)
    for (const degrees of [24, -30]) {
      const { lean, body } = read(slab(degrees))
      expect(Math.abs(lean / radians - degrees)).toBeLessThan(3)
      expect(body.right - body.left).toBeGreaterThan((body.high - body.low) * 2)
    }
  })

  it("reaches the ground with a leg that stands further back", () => {
    const stool = read(
      (x, y) =>
        (x > 50 && x < 110 && y > 30 && y < 45) ||
        (x > 50 && x < 58 && y < 90 && y > 30) ||
        (x > 102 && x < 110 && y < 84 && y > 30),
    )
    expect(stool.base.at(1)!).toBeLessThan(0.02)
    expect(stool.base.at(-2)!).toBeGreaterThan(0.1)
  })

  it("prints the thing inside the photo, and lets the ground through a white one", () => {
    const { print, box, pale } = read((x, y) => x > 4 && x < 40 && y > 80 && y < 116)
    expect(print.x).toBe(0)
    expect(print.y + print.height).toBeCloseTo(height / width)
    expect(box.x).toBeLessThan(print.width)
    expect(pale).toBe(false)
    expect(read(slab(0), 246).pale).toBe(true)
  })

  it("says so when nothing is cut out", () => {
    expect(() => read(() => false)).toThrow("empty")
  })
})
