import { describe, expect, it } from "vitest"
import { frameAt, moves, playedOf } from "./clip.js"

const steady = Array.from({ length: 48 }, (_, at) => at / 24)
const uneven = [0.1, 0.14, 0.3, 0.31, 0.9]

const boxed = (letters: string) => new Blob([new Uint8Array(4), letters])

describe("a video as a material", () => {
  it("shows each frame of a video of the film's own speed once", () => {
    expect(steady.map((_, at) => frameAt(steady, at / 24))).toEqual(steady.map((_, at) => at))
  })

  it("holds a frame until the next is due, also when frames are uneven", () => {
    expect([0, 0.03, 0.05, 0.2, 0.205, 0.7, 5].map((at) => frameAt(uneven, at))).toEqual([0, 0, 1, 2, 2, 3, 4])
  })

  it("keeps the film's own speed when its times were rounded to milliseconds", () => {
    const rounded = steady.map((at) => Math.round(at * 1000) / 1000)
    expect(steady.map((_, at) => frameAt(rounded, at / 24))).toEqual(steady.map((_, at) => at))
  })

  it("leaves out the frames that were trimmed off its start", () => {
    expect(playedOf([0.04, -0.08, 0, -0.04, 0.08])).toEqual([0, 0.04, 0.08])
    expect(playedOf([-0.08, -0.04])).toEqual([-0.08, -0.04])
  })

  it("starts and stops at the frames that were chosen", () => {
    const part = { from: 10, to: 12 }
    expect([-1, 0, 1 / 24, 2 / 24, 1].map((at) => frameAt(steady, at, part))).toEqual([10, 10, 11, 12, 12])
    expect(frameAt(steady, 1, { from: 90, to: 99 })).toBe(47)
  })

  it("is told from a picture by what is in the file, not by its name", async () => {
    const files = ["ftypisom", "ftypqt  ", "moov....", "ftypavif", "ftypheic", "JFIF...."]
    expect(await Promise.all(files.map(async (letters) => moves(boxed(letters))))).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
    ])
  })
})
