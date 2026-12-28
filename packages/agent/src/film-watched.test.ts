import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import type { DeckHost, FilmShown } from "./deck-host.js"
import type { FilmWatched } from "./film-watched.js"
import { openFilm, photo } from "./testing/open-film.js"

type Filmed = NonNullable<DeckHost["filmed"]>
type Told = Partial<FilmWatched["shots"][number]>

const box = (x: number, y: number, w: number, h: number) =>
  `kind: "shape", shape: "rect", box: ${JSON.stringify({ x, y, w, h })}`
const two = `const one = insert({ kind: "shot", name: "Ask", beats: 8 })
  const card = insert({ parent: one, name: "Card", ${box(200, 200, 900, 600)} })
  const next = insert({ kind: "shot", name: "Plan", beats: 6 })
  const plan = insert({ parent: next, name: "Plan card", ${box(1200, 200, 300, 600)} })
`

function watching(
  told: (id: string, at: number) => Told = () => ({}),
  big = 0.3,
  whole: Omit<FilmWatched, "shots" | "calm"> = { rests: [], ending: 2 },
) {
  const asks: { readonly shots: readonly doom.NodeId[]; readonly beats: readonly number[] | undefined }[] = []
  const filmed: Filmed = async (_deck, fold, shots, beats): Promise<FilmShown> => {
    asks.push({ shots, beats })
    const all = doom.slidesOf(fold).map(({ id }) => id)
    const quiet = {
      faults: [],
      jumps: [],
      idle: [],
      short: [],
      framed: [],
      used: 1,
      smallest: 0.05,
      nearer: 1,
      tallest: 0.2,
      speaks: true,
      plays: [],
      sounds: [],
    }
    return {
      sheets: [{ data: `moments ${String(asks.length)}`, shots }],
      notes: [],
      film: {
        shots: all.map((id, at) => ({ id, ...quiet, ...told(id, at) })),
        calm: { still: 1 - big - 0.1, small: 0.1, big },
        ...whole,
      },
    }
  }
  const screenshots: DeckHost["screenshots"] = async () => new Map()
  return { asks, host: { filmed, screenshots } }
}

it("shows a whole film of layers as it moves, with how calm it is and what its joins carry", async () => {
  const { asks, host } = watching((_, at) => (at === 0 ? {} : { carried: 2, holds: true }), 0.8)
  const { landed, pictures } = await openFilm(host)
  const { result, film, sheets, note } = await landed(`${two}screenshot(); ({ one, next })`)
  expect(asks).toEqual([{ shots: [result.one, result.next], beats: undefined }])
  expect(pictures).toEqual(["moments 1"])
  expect(sheets).toEqual([[result.one, result.next]])
  expect(film).toEqual({
    still: {},
    nothingMoves: "10%",
    aSmallPartMoves: "10%",
    aLargePartMoves: "80%",
    joins: [{ into: result.next, carried: 2, holds: true }],
    plays: { [result.one]: [], [result.next]: [] },
    sounds: { [result.one]: [], [result.next]: [] },
  })
  expect(String(note)).toContain("moves in 80% of the film")
})

it("shows one shot at the beats asked for, and refuses beats it does not have", async () => {
  const { asks, host } = watching()
  const { landed, run } = await openFilm(host)
  const { result, screenshots, film } = await landed(`${two}screenshot({ target: next, beats: [2, 2.5] }); ({ next })`)
  expect(asks).toEqual([{ shots: [result.next], beats: [2, 2.5] }])
  expect(screenshots).toEqual([result.next])
  expect(film).toEqual({ plays: { [result.next]: [] }, sounds: { [result.next]: [] } })
  await landed(`screenshot({ target: "${result.next}", beats: { from: 1, to: 6 } })`)
  expect(asks[1]!.beats).toHaveLength(12)
  expect([asks[1]!.beats![0], asks[1]!.beats!.at(-1)]).toEqual([1, 6])
  const many = await landed(
    `screenshot({ target: "${result.next}", beats: [0, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 2, 3, 4, 4.5, 5, 5.5, 6] })`,
  )
  expect(asks[2]!.beats).toHaveLength(12)
  expect(String(many.result)).toContain("the last 2 are not in it")
  const refusal = async (fields: string) => String((await run(`screenshot(${fields})`)).note)
  expect(await refusal(`{ target: "${result.next}", beats: [2, 9] }`)).toContain("from 0 to 6")
  expect(await refusal(`{ beats: [2] }`)).toContain("Name the shot too")
})

it("names what goes wrong in the shots it shows, and only there", async () => {
  const wrong = (layer: string): Told => ({
    carried: 0,
    holds: false,
    idle: [3],
    briefs: [
      { layer, beat: 3.96, why: "ends" },
      { layer, beat: 2, why: "leaves" },
    ],
    empty: [4, 5.5],
    faults: [
      { why: "late", layer, move: 2 },
      { why: "clash", layer, move: 3, names: "ink, scale", other: 1 },
      { why: "no-number", layer, move: 1 },
      { why: "circle", layer, move: 1 },
    ],
    short: [{ layer, seconds: 0.5, needs: 1.4 }],
    overs: [{ over: layer, under: layer, start: 4.1, end: 5.36 }],
    strays: [{ layer, side: "right", start: 2.26, end: 4 }],
    edges: [layer],
    small: { layer, start: 2, end: 5, size: 35.6, needs: 49.9 },
    jumps: [{ from: layer, to: layer, by: 0.01 }],
  })
  let layer = ""
  const { host } = watching(() => wrong(layer))
  const { landed } = await openFilm(host)
  const { result } = await landed(`${two};({ next, plan })`)
  layer = result.plan
  const { problems } = await landed(`screenshot({ target: "${result.next}" })`)
  expect((problems as { code: string }[]).map(({ code }) => code)).toEqual([
    "join-cut",
    "join-jump",
    "move-late",
    "move-clash",
    "move-nothing",
    "press-idle",
    "press-unseen",
    "press-unseen",
    "words-short",
    "words-over",
    "layer-stray",
    "words-edge",
    "words-small",
    "shot-empty",
  ])
  expect(problems[1].note).toContain("jumps 19 px")
  expect(problems[2]).toMatchObject({ node: result.plan, note: expect.stringContaining('Move 2 of "Plan card"') })
  expect(problems[3].note).toContain("changes ink, scale while move 1 is still changing it")
  expect(problems[6].note).toContain("ends right after the press on")
  expect(problems[7].note).toContain("is on its way out as it is pressed at beat 2,")
  expect(problems[8].note).toContain("stands still for 0.5 s and takes 1.4 s")
  expect(problems[9].note).toContain("lie over each other from beat 4.1 to 5.4")
  expect(problems[10].note).toContain("shows at the right edge of the picture from beat 2.3 to 4.")
  expect(problems[11].note).toContain("touches both sides")
  expect(problems[12].note).toContain("show at 36 px. On a phone nobody can read less than 50")
})

it("names the words that something lies on, and what lies there", async () => {
  let [layer, card] = ["", ""]
  const said = ["Night", "Fri 15", "9 pm to 7 am", "Give away"]
  const { host } = watching(() => ({
    covered: { words: said.map((each) => ({ layer, said: each })), by: [card], start: 1.26, end: 3.75 },
  }))
  const { landed } = await openFilm(host)
  const { result } = await landed(`${two};({ next, plan, card })`)
  ;[layer, card] = [result.plan, result.card]
  const { problems } = await landed(`screenshot({ target: "${result.next}" })`)
  const [found, ...more] = problems as { readonly code: string; readonly node: string; readonly note: string }[]
  expect(more).toEqual([])
  expect(found).toMatchObject({ code: "words-covered", node: result.plan })
  expect(found!.note).toContain('From beat 1.3 to 3.8 "Card"')
  expect(found!.note).toContain('covers a part of these words: "Night", "Fri 15", "9 pm to 7 am" and 1 more.')
})

it("says why there is no picture, and still takes the shots of a photo the old way", async () => {
  const note = "No pictures of the film's moments: the server is painting other slides."
  const taken: (readonly string[])[] = []
  const { landed, pictures } = await openFilm({
    filmed: async () => ({ failure: "refused", note }),
    screenshots: async (_deck, _fold, slides) => {
      taken.push(slides)
      return new Map(slides.map((slide) => [slide, `still ${slide}`]))
    },
  })
  const { result, ...answer } = await landed(`${photo}${two}const lit = insert({ kind: "shot", photo, beats: 4 })
    screenshot({ target: one })
    screenshot({ target: lit })
    ;({ lit })`)
  expect(answer.note).toContain(note)
  expect(taken).toEqual([[result.lit]])
  expect(pictures).toEqual([`still ${String(result.lit)}`])
})

it("says what moves when, and what the whole film lacks", async () => {
  let layers: string[] = []
  const play = (at: number) => ({ layer: layers[at % 2]!, start: 1.02, end: 2 + at / 10 })
  const { host } = watching(
    () => ({
      tallest: 0.06,
      plays: [...[0, 1, 2, 3].map(play), { ...play(0), start: 3, press: true }],
      sounds: [
        { at: 0, sound: "swish", by: "join" },
        { at: 1.02, end: 2.51, sound: "keys", layer: layers[0]!, move: 2 },
        ...Array.from({ length: 60 }, (_, at) => ({ at: 3 + at / 10, sound: "land" })),
      ],
    }),
    0.3,
    {
      rests: [
        { shot: "n:3", beat: 0, seconds: 1.8 },
        { shot: "n:3", beat: 2, seconds: 2.4 },
        { shot: "n:3", beat: 7, seconds: 0.4 },
      ],
      ending: 0.4,
      flashes: { found: [{ from: { shot: "n:3", beat: 4.25 }, to: { shot: "n:3", beat: 6 }, count: 3.5 }] },
    },
  )
  const { landed } = await openFilm(host)
  const { result } = await landed(`${two};({ next, plan, card })`)
  layers = [result.card, result.plan]
  const { film, problems } = await landed("screenshot()")
  expect(film.plays[result.next]).toEqual(["1 to 2.3: Card, Plan card, Card and 1 more", "3 to 2: Card presses"])
  const heard = film.sounds[result.next] as readonly string[]
  expect(heard.slice(0, 2)).toEqual(["0: swish, join", "1 to 2.5: keys, Card move 2"])
  expect(heard.at(-1)).toBe("2 more, to beat 8.9")
  expect((problems as { code: string }[]).map(({ code }) => code)).toEqual([
    "shot-dead",
    "film-flash",
    "film-ending",
    "film-timid",
  ])
  expect(problems[1]).toMatchObject({
    node: "n:3",
    note: expect.stringContaining("light and dark 3.5 times in one second, from beat 4.3 to 6."),
  })
})

it("says when words lie partly outside the picture, and which signs a film can't draw", async () => {
  let layer = ""
  const { host } = watching(() => ({
    short: [{ layer, seconds: 0, needs: 1.4, outside: 3 }],
    lost: [
      { layer, signs: ["\u{1F600}", "\u{1F34A}"], later: true },
      {
        layer,
        signs: Array.from("\u2318\u2325\u21E7\u23CE\u232B\u20AB\u20BF\u2605\u2713\u2611\u2665\u266B\u25A0\u25CF"),
      },
    ],
  }))
  const { landed } = await openFilm(host)
  const { result } = await landed(`${two};({ next, plan })`)
  layer = result.plan
  const { problems } = await landed(`screenshot({ target: "${result.next}" })`)
  const notes = (problems as { code: string; note: string }[]).map(({ code, note }) => `${code}: ${note}`)
  expect(notes[0]).toContain("words-short: ")
  expect(notes[0]).toContain("for 3 s a part of it lies outside the picture")
  expect(notes[1]).toMatch(
    /^words-lost: "Plan card" .* changes to words with "\u{1F600} \u{1F34A}", which no typeface/u,
  )
  expect(notes[2]).toMatch(/^words-lost: "Plan card" .* holds "\u2318 .* \u266B" and 2 more, .* another font/u)
})
