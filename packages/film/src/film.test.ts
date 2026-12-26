import { describe, expect, it } from "vitest"
import { checkFilm, cutsOf, type Film, heldAt, lengthOf, type Material, sceneOf, seenAt, sizeOf } from "./film.js"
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

describe("a film whose shots show other shots", () => {
  const paper: Material = { id: "paper", from: { shot: "inner", beat: 1 }, thick: 0, colors: ["white"] }
  const inner = sampleShot({ id: "inner", skipped: true })
  const outer = sampleShot({ id: "outer", beats: 6, actors: [sampleActor({ cast: "paper", form: "print" })] })
  const [ball] = sampleFilm().material

  it("plays only the shots that are not skipped, and still hands the shown ones over", () => {
    const shown = sampleFilm({ shots: [inner, outer], material: [ball!, paper] })
    expect(cutsOf(shown).map(({ shot, at }) => [shot.id, at])).toEqual([["outer", 0]])
    expect(lengthOf(shown)).toBe(lengthOf(film([6])))
    expect(sceneOf(shown).shown).toEqual([inner])
  })

  it("is refused when a shot ends up inside itself", () => {
    const circle = { ...paper, id: "ball", from: { shot: "outer", beat: 1 } }
    expect(() => {
      checkFilm(sampleFilm({ shots: [inner, outer], material: [circle, paper] }))
    }).toThrow("shows itself")
    expect(() => {
      checkFilm(sampleFilm({ shots: [inner, outer], material: [ball!, paper] }))
    }).not.toThrow()
  })
})

describe("a shot that stands still for a while", () => {
  const times = [0, 1, 2, 3, 5, 6, 8]

  it.each([
    { stops: {}, held: [0, 1, 2, 3, 5, 6, 8] },
    { stops: { freeze: 2 }, held: [0, 1, 2, 2, 2, 2, 2] },
    { stops: { freeze: 2, thaw: 5 }, held: [0, 1, 2, 2, 2, 3, 5] },
  ])("holds its beat with $stops", ({ stops, held }) => {
    expect(times.map((beat) => heldAt({ beats: 8, ...stops }, beat))).toEqual(held)
  })

  it("says when a moment is seen, and never for one after the end of a freeze that stays", () => {
    expect([1, 2, 3].map((held) => seenAt({ beats: 8, freeze: 2, thaw: 5 }, held))).toEqual([1, 2, 6])
    expect([1, 2, 3].map((held) => seenAt({ beats: 8, freeze: 2 }, held))).toEqual([1, 2, Infinity])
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
