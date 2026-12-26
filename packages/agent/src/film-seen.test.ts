import type { ShotMoment, StandingBox } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { seenProblems } from "./film-seen.js"
import { shotIn } from "./film-problems.js"
import { openFilm, photo } from "./testing/open-film.js"

type Placed = Partial<Omit<ShotMoment, "beat">>

const middle: StandingBox = [0.35, 0.2, 0.3, 0.6]
const away = (box: StandingBox, by: number): StandingBox => [box[0] + by, box[1], box[2], box[3]]
const word = (text: string, from: number, wide = 0.1): ShotMoment["letters"] =>
  [...text].map((letter, at) => [letter, from + at * wide, 0.4, wide * 0.9, 0.2] as const)

async function told(fields: string, placed: (beat: number) => Placed) {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${photo}; insert({ kind: "shot", photo, beats: 4, ${fields} })`)
  const slide = result as doom.NodeId
  const moments = Array.from({ length: 9 }, (_, at) => ({
    beat: at / 2,
    things: [middle],
    letters: [],
    ...placed(at / 2),
  }))
  return seenProblems(slide, shotIn(fold(), slide)!, moments).map(({ code, note }) => [code, note])
}

describe("what is measured in the pictures of a shot", () => {
  it("says nothing of a product that stands whole and moves", async () => {
    expect(await told("", (beat) => ({ things: [away(middle, beat / 50)] }))).toEqual([])
    expect(await told("", (beat) => ({ things: [[-0.2 - beat / 50, -0.3, 1.4, 1.6]] }))).toEqual([])
  })

  it("names the letters that a product hides, and those that never stand whole in the picture", async () => {
    const drift = (beat: number) => [away(middle, beat / 100)]
    expect(await told('words: "KITES"', (beat) => ({ things: drift(beat), letters: word("KITES", 0.25) }))).toEqual([
      [
        "seen-covered",
        'The product stands in front of the letters "I T E S". Keep them clear of it, unless they can be read through it.',
      ],
    ])
    expect(
      await told('words: { text: "KITE", place: "floor" }', (beat) => ({
        things: drift(beat),
        letters: word("KITE", 0.3),
      })),
    ).toEqual([])
    expect(
      await told('words: "ONE_"', (beat) => ({
        things: [away([0.75, 0.4, 0.2, 0.4], beat / 100)],
        letters: word("ONE", -0.15),
      })),
    ).toEqual([["seen-cropped", 'The letters "O N" are cut off by the edge of the picture.']])
  })

  it("knows the small line that lies over the product, and a word that is cut off only at the end", async () => {
    const lined = [...word("TWO", 0.05), ...word("12March", 0.2)]
    const seen = (beat: number) => ({ things: [away(middle, beat / 100)], letters: lined })
    expect(await told('words: { text: "TWO_", line: "12 March" }', seen)).toEqual([])
    const pushed = await told('words: { text: "KITE", place: "floor" }', (beat) => ({
      things: [away(middle, beat / 100)],
      letters: word("KITE", 0.1 - beat / 20),
    }))
    expect(pushed).toEqual([["seen-cropped", 'The letters "K" are cut off by the edge of the picture.']])
  })

  it("lets a camera travel along a line that is longer than the picture", async () => {
    const along = await told('words: "ONE MORNING_"', (beat) => ({
      things: [[1.3 - beat / 4, 0.4, 0.2, 0.4]],
      letters: word("ONEMORNING", 0.1 - beat / 4, 0.12),
    }))
    expect(along).toEqual([])
  })

  it("says when a product is cut off at the end, small, or not there, and when nothing moves", async () => {
    expect(await told("", (beat) => ({ things: [away(middle, beat / 8)] }))).toEqual([
      ["seen-cut", "The last frame shows 50% of the product."],
    ])
    expect(await told("", (beat) => ({ things: [[0.6 + beat / 50, 0.2, 0.7, 0.9]] }))).toEqual([])
    expect(await told('actors: [{ move: "out" }]', (beat) => ({ things: [away(middle, beat / 8)] }))).toEqual([])
    expect(await told("", (beat) => ({ things: [[0.4 + beat / 50, 0.4, 0.1, 0.2]] }))).toEqual([
      ["seen-small", "The product never fills more than 20% of the picture."],
    ])
    expect(await told("", (beat) => ({ things: [beat < 2 ? null : away(middle, beat / 50)] }))).toEqual([
      ["seen-nothing", "The picture is empty from beat 0 to 1.5."],
    ])
    expect(await told("", (beat) => ({ things: [away(middle, Math.min(beat, 1) / 50)] }))).toEqual([
      ["seen-calm", "Nothing moves from beat 1 to 4."],
    ])
    const arrives = await told('words: "KITE"', () => ({ things: [[0.1, 0.1, 0.2, 0.4]], letters: word("KITE", 0.5) }))
    expect(arrives).toEqual([["seen-calm", "Nothing moves from beat 1 to 4."]])
    expect(await told("", (beat) => (beat > 0 ? { things: [] } : {}))).toEqual([])
    expect(await told("light: { sweep: 40 }", () => ({}))).toEqual([])
    expect(await told('actors: [{ move: "spin" }]', () => ({}))).toEqual([])
  })

  it("leaves a shot alone that directs itself, or that no tab has measured", async () => {
    expect(await told('set: { name: "avalanche" }', () => ({ things: [null] }))).toEqual([])
    expect(seenProblems("s:1" as doom.NodeId, {} as doom.FilmShot, [])).toEqual([])
  })
})

it("tells an agent what was measured beside the picture it asked for", async () => {
  const still: readonly ShotMoment[] = [0, 1, 2, 3, 4].map((beat) => ({ beat, things: [middle], letters: [] }))
  const { landed, pictures } = await openFilm({
    screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "picture"])),
    sheet: async () => "sheet",
    moments: () => still,
  })
  const { problems } = await landed(`${photo}
    insert({ kind: "shot", name: "Still", photo }); screenshot({ target: get().shots[0].id })`)
  expect(pictures).toEqual(["picture"])
  expect(problems).toEqual([expect.objectContaining({ code: "seen-calm", node: expect.any(String) })])
  const whole = await landed("screenshot()")
  expect(whole.problems).toEqual(problems)
})
