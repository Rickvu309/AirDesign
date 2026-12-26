import { describe, expect, it } from "vitest"
import { spinOf } from "./spin.js"

const films = [
  { bpm: 124, fps: 24 },
  { bpm: 90, fps: 30 },
  { bpm: 128, fps: 60 },
  { bpm: 174, fps: 25 },
]
const long = 6

describe("a tray that spins until its products stand", () => {
  it.each(films)("puts a product in the same place in every frame, at $bpm and $fps", (tempo) => {
    const { still, turned, open } = spinOf(long, tempo, null)
    for (let frame = Math.ceil(still * tempo.fps); frame < long * tempo.fps; frame++) {
      const middle = turned((frame + 0.5) / tempo.fps)
      expect(Math.abs(middle - Math.round(middle))).toBeLessThan(0.02)
      expect(open((frame + 0.5) / tempo.fps)).toBeLessThan(0.05)
    }
  })

  it.each(films)("begins with one product in front, and never turns back, at $bpm and $fps", (tempo) => {
    const { turned, snap } = spinOf(long, tempo, null)
    expect(turned(0)).toBe(0)
    let last = 0
    for (let at = 0; at < long; at += 0.01) {
      expect(turned(at)).toBeGreaterThanOrEqual(last - 1e-6)
      last = turned(at)
      if (at < snap - 0.02) expect(turned(at + 0.01) - last).toBeLessThan(0.03)
    }
  })

  it.each(films)("lets the product in front land on every beat, at $bpm and $fps", (tempo) => {
    const { danced, many } = spinOf(long, tempo, null)
    for (let beat = 5; beat < 10; beat++) {
      const phase = danced(0, (beat * 60) / tempo.bpm)
      expect(Math.min(phase, 1 - phase)).toBeLessThan(1e-6)
      expect(danced(many, beat)).toBeCloseTo(danced(0, beat))
    }
  })

  it("fits a short shot, and takes as many products as it is asked", () => {
    expect(spinOf(3, films[0]!, null).still).toBeLessThan(2.7)
    expect(spinOf(long, films[0]!, 18).many).toBe(18)
    expect(spinOf(long, films[0]!, 500).many).toBe(32)
  })
})
