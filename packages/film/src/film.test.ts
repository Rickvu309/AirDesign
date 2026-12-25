import { describe, expect, it } from "vitest"
import { checkFilm, cutsOf, type Film, lengthOf, sizeOf } from "./film.js"
import { sampleActor, sampleFilm, sampleShot } from "./testing/sample-film.js"

const film = (beats: readonly number[], tempo: Partial<Film> = {}): Film => {
  const [first, ...rest] = beats.map((length, at) => sampleShot({ id: `shot-${String(at)}`, beats: length }))
  return sampleFilm({ shots: [first!, ...rest], ...tempo })
}

describe("cutting a film into frames", () => {
  it.each([
    { bpm: 124, fps: 24 },
    { bpm: 97, fps: 30 },
    { bpm: 141, fps: 60 },
  ])("leaves no gap and no overlap at $bpm beats a minute and $fps frames a second", (tempo) => {
    const whole = film([5, 4, 0.5, 8, 1.25, 7], tempo)
    const cuts = cutsOf(whole)
    let next = 0
    for (const { at, frames, drawn } of cuts) {
      expect(at).toBe(next)
      expect(drawn).toBeGreaterThanOrEqual(frames)
      next = at + frames
    }
    expect(next).toBe(lengthOf(whole))
  })

  it("draws the same number of frames for a shot wherever it stands", () => {
    const drawn = (beats: readonly number[], at: number) => cutsOf(film(beats))[at]?.drawn
    expect(drawn([5, 3, 4], 1)).toBe(drawn([3, 5, 4], 0))
    expect(drawn([5, 3, 4], 1)).toBe(drawn([4, 5, 3], 2))
  })
})

describe("the size of the picture", () => {
  it.each([
    { shape: "16:9" as const, short: 1080, size: [1920, 1080] },
    { shape: "9:16" as const, short: 1080, size: [1080, 1920] },
    { shape: "1:1" as const, short: 1080, size: [1080, 1080] },
    { shape: "16:9" as const, short: 2160, size: [3840, 2160] },
  ])("is $size for $shape at $short", ({ shape, short, size }) => {
    expect(sizeOf(shape, short)).toEqual(size)
  })
})

describe("a film that would freeze the tab", () => {
  const cloned = (n: number) => {
    const actor = sampleActor()
    return sampleFilm({ shots: [sampleShot({ actors: [{ ...actor, clone: { ...actor.clone, n } }] })] })
  }

  it("is refused for its length or its clones", () => {
    expect(() => {
      checkFilm(film([400_000]))
    }).toThrow("over an hour")
    expect(() => {
      checkFilm(film([4, -1]))
    }).toThrow("no length")
    expect(() => {
      checkFilm(film([64], { bpm: 1e9 }))
    }).toThrow("tempo")
    expect(() => {
      checkFilm(cloned(20_001))
    }).toThrow("clones")
  })

  it("is let through at the most the saved format allows", () => {
    expect(() => {
      checkFilm(cloned(20_000))
    }).not.toThrow()
  })
})
