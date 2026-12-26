import { identityMatrix } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { ramp, steps } from "./colors.js"
import { dots } from "./dots.js"
import { fine, flow, flowed } from "./flow.js"
import { onceThere } from "../feel.js"
import { joinOf, standing } from "./moving.js"
import { hexOf } from "../hex.js"

const white = hexOf([255, 255, 255])
const blue = hexOf([26, 92, 255])
const pine = hexOf([12, 43, 35])
const moss = hexOf([18, 71, 58])
const lime = hexOf([216, 240, 106])

const size = { w: 1920, h: 1080 }
const colors = [pine, moss, lime] as const
const drawn = (beat: number) => {
  const into = new Uint8ClampedArray(fine.w * fine.h * 4)
  flow(ramp(colors), size, "bottom", beat, into)
  return into
}

describe("a ground that moves", () => {
  it("runs through the colours it was given, exactly", () => {
    const made = ramp(colors)
    expect(Array.from(made.slice(0, 3))).toEqual([0x0c, 0x2b, 0x23])
    expect(Array.from(made.slice((steps - 1) * 3))).toEqual([0xd8, 0xf0, 0x6a])
    expect(Array.from(ramp([blue]).slice(300, 303))).toEqual([0x1a, 0x5c, 0xff])
  })

  it("is the same picture for the same beat, and changes little from one picture to the next", () => {
    const [one, next] = [drawn(6), drawn(6 + 2 / 60)]
    expect(drawn(6)).toEqual(one)
    const apart = one.map((each, at) => Math.abs(each - next[at]!))
    expect(Math.max(...apart)).toBeGreaterThan(0)
    expect(Math.max(...apart)).toBeLessThan(6)
  })

  it("keeps the last colour at its own side, so words have a calm place", () => {
    for (const beat of [0, 8, 16, 40]) {
      const row = (y: number) =>
        Array.from({ length: 20 }, (_, at) => flowed({ x: (at + 0.5) / 20, y }, 16 / 9, "bottom", beat))
      const middle = (values: readonly number[]) => values.reduce((sum, each) => sum + each, 0) / values.length
      expect(middle(row(0.95))).toBeGreaterThan(middle(row(0.25)) + 0.15)
      expect(middle(row(0.25))).toBeLessThan(0.25)
    }
  })

  it("rests until something happens, sends one wave from there, and rests again", () => {
    const view = { x: 0, y: 0, ...size }
    const lit = (beat: number) => dots(view, size.h, [{ at: 2, x: 960, y: 540 }], beat).filter((dot) => dot.lit > 0.05)
    expect(lit(2)).toEqual([])
    expect(lit(5)).toEqual([])
    const far = (beat: number) => Math.max(...lit(beat).map(({ x, y }) => Math.hypot(x - 960, y - 540)))
    expect(far(2.1)).toBeLessThan(260)
    expect(far(2.6)).toBeGreaterThan(far(2.2) + 200)
  })

  it("lights nothing at once when a press lands", () => {
    const [near] = dots({ x: 958, y: 538, w: 2, h: 2 }, size.h, [{ at: 2, x: 957, y: 540 }], 2.001)
    expect(near!.lit).toBeLessThan(0.05)
  })

  it("never goes back to the old colours once a springy turn has arrived", () => {
    const feel = onceThere("bouncy")
    const times = Array.from({ length: 60 }, (_, at) => feel(at / 60))
    const arrived = times.findIndex((time) => time >= 1)
    expect(arrived).toBeGreaterThan(0)
    expect(times.slice(arrived).every((time) => time === 1)).toBe(true)
  })

  it("covers what the camera sees, on the same places wherever it stands", () => {
    const all = dots({ x: 0, y: 0, ...size }, size.h, [], 0)
    const close = dots({ x: 700, y: 300, w: 640, h: 360 }, size.h, [], 0)
    const places = new Set(all.map(({ x, y }) => `${x.toFixed(3)} ${y.toFixed(3)}`))
    expect(close.length).toBeGreaterThan(80)
    expect(close.every(({ x, y }) => places.has(`${x.toFixed(3)} ${y.toFixed(3)}`))).toBe(true)
  })

  it("takes new colours from a layer, from a side, or all at once", () => {
    const turn = { at: 1, beats: 1, colors }
    const from = { x: 100, y: 200, w: 300, h: 80 }
    expect(joinOf({ ...turn, from }, [2, 0, 0, 2, 10, 0])).toEqual({
      how: "grow",
      card: { area: { x: 210, y: 400, w: 600, h: 160 }, radius: 80, reach: 0 },
    })
    expect(joinOf({ ...turn, side: "left" }, identityMatrix)).toEqual({ how: "wipe", side: "left" })
    expect(joinOf(turn, identityMatrix)).toEqual({ how: "fade" })
  })

  it("ends in the colours of its last turn, and keeps an unfinished one apart", () => {
    const at = (beat: number) =>
      standing(
        {
          kind: "moving",
          look: "plain",
          colors: [white],
          turns: [
            { at: 1, beats: 1, colors: [blue] },
            { at: 4, beats: 2, colors: [pine] },
          ],
        },
        beat,
      )
    const seen = [1, 1.5, 3, 5, 6].map((beat) => [at(beat).colors[0], at(beat).turning.length])
    expect(seen).toEqual([
      [white, 0],
      [white, 1],
      [blue, 0],
      [blue, 1],
      [pine, 0],
    ])
  })
})
