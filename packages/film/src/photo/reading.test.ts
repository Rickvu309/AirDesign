import { describe, expect, it } from "vitest"
import { readingOf } from "./reading.js"

function recording(length: number, breaksAt = -1) {
  const open = new Set<object>()
  let broken = false
  async function* from(first: number) {
    for (let frame = first; frame < length; frame++) {
      await Promise.resolve()
      if (frame === breaksAt && !broken) {
        broken = true
        throw new Error("could not decode")
      }
      const sample = { frame, close: () => open.delete(sample) }
      open.add(sample)
      yield sample
    }
  }
  return {
    open,
    reading: readingOf(from, ({ frame }: { readonly frame: number; readonly close: () => void }) => frame),
  }
}

describe("reading the frames of a video", () => {
  it("gives the frame that was asked for, forwards, backwards and far away", async () => {
    const { reading, open } = recording(400)
    for (const frame of [0, 1, 2, 30, 3, 399, 200, 201, 31, 0]) expect((await reading.read(frame)).frame).toBe(frame)
    expect(open.size).toBeLessThanOrEqual(3)
    reading.rest()
    expect(open.size).toBe(0)
  })

  it("fails for the frame that could not be read, and reads it when asked again", async () => {
    const { reading } = recording(40, 6)
    await reading.read(0)
    await expect(reading.read(6)).rejects.toThrow("could not decode")
    for (const frame of [6, 7, 20]) expect((await reading.read(frame)).frame).toBe(frame)
  })

  it("holds the last frame there is", async () => {
    const { reading } = recording(10)
    await reading.read(4)
    expect((await reading.read(12)).frame).toBe(9)
  })
})
