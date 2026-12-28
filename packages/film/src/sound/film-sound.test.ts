import { expect, test } from "vitest"
import type { Film, FilmShot, Shot } from "../film.js"
import type { Cue, FlatShot } from "../flat/shot.js"
import { lengthOf } from "../film.js"
import { sampleActor, sampleFilm, sampleShot } from "../testing/sample-film.js"
import { heardOf } from "./heard.js"
import { type Kit, kitFrom } from "./kit.js"
import { loudness, rate } from "./level.js"
import { mixOf, performed } from "./mix.js"
import { planOf } from "./plan.js"
import { restOf } from "./rest.js"

const names =
  "marimba bass pizz vibes piano kalimba bow trumpet trombone horn tuba low high cello violin clap solo snap shakeD shakeU wood cajon slap hat open conga quinto tamb tri snare march big boom tom frame crash swell timp cut wet nick glass flap card pop drip swish tap space down up".split(
    " ",
  )
const click = Math.round(0.03 * rate)

function clickKit(): Kit {
  const sheet = Float32Array.from({ length: rate }, (_, index) => (index === click ? 1 : 0))
  for (let index = 0; index < 4800; index++)
    sheet[rate / 2 + index] = 0.5 * Math.sin(index / 9) * Math.exp(-index / 900)
  const takes = Object.fromEntries(names.map((name) => [name, [[0, 0.5, 0.1, 0, 1, 60]]]))
  return kitFrom({ files: ["one"], takes }, [sheet])
}

const rest = async () => undefined
const move = (how: Shot["actors"][0]["move"]["how"], every: number) => ({ how, every, amount: 1 })
const shots = [
  sampleShot({ id: "one", beats: 4, actors: [sampleActor({ move: move("float", 4) })] }),
  sampleShot({ id: "two", beats: 6, actors: [sampleActor({ move: move("gather", 4) })] }),
  sampleShot({ id: "three", beats: 6, actors: [sampleActor({ move: move("still", 4) })] }),
] as const
const filmFor = (music: string, more: Partial<Film> = {}): Film => ({
  ...sampleFilm({ shots: [...shots] }),
  bpm: 127,
  fps: 30,
  score: { key: 2, music, sounds: { one: "breath", two: "hit", three: "hit" } },
  ...more,
})

async function heard(film: Film) {
  return mixOf(await performed(clickKit(), film, rest), film, rest)
}
const loudest = (samples: Float32Array, from: number, to: number) =>
  samples
    .subarray(Math.round(from * rate), Math.round(to * rate))
    .reduce((most, value) => Math.max(most, Math.abs(value)), 0)

test.each(["calm", "juice", "midnight", "parade"])(
  "%s is exactly as long as the film, level, unclipped and repeatable",
  async (music) => {
    const film = filmFor(music)
    const [left, right] = await heard(film)
    expect(left).toHaveLength(Math.round((lengthOf(film) / film.fps) * rate))
    expect(Math.abs(loudness(left, right).all + 15)).toBeLessThan(1)
    expect(loudest(left, 0, 60)).toBeLessThan(0.9)
    expect((await heard(film))[0]).toEqual(left)
  },
)

test("a person's own song takes the place of the music, and the presses stay", async () => {
  const film = filmFor("juice")
  const length = Math.round((lengthOf(film) / film.fps) * rate)
  const tone = Float32Array.from({ length }, (_, index) => 0.2 * Math.sin(index / 20))
  const cut = { pair: [tone, tone], key: 5 } as const
  const own = { ...film, score: { ...film.score!, song: { media: "a", gain: 1 } } }
  const stems = await performed(clickKit(), own, rest, cut)
  expect(loudest(stems.music[0], 0.2, 1.5)).toBeCloseTo(0.2, 2)
  expect(loudest(stems.music[0], 0, 60)).toBeLessThan(0.201)
  expect(loudest(stems.moves[0], 0, 60)).toBeGreaterThan(0.01)
  expect(heardOf(own).song).toEqual({ media: "a", gain: 1 })
  expect(heardOf({ ...own, score: { ...own.score, music: "none" } }).song).toBeUndefined()
})

test("a film of a sixth of a second is level too, not crushed", async () => {
  const [left, right] = await heard(filmFor("juice", { bpm: 190, shots: [sampleShot({ id: "one", beats: 0.5 })] }))
  expect(loudness(left, right).all).toBeLessThan(-14)
  expect(loudest(left, 0, 1)).toBeLessThan(0.86)
})

test("a film with no music it knows and little moving stays quiet", async () => {
  const still = [sampleShot({ id: "one", beats: 8, actors: [sampleActor({ move: move("still", 4) })] })] as const
  const [left, right] = await heard(filmFor("none", { shots: still }))
  expect(loudness(left, right).all).toBeLessThan(-17)
})

test("work on a sound stops as soon as a newer one is wanted", async () => {
  const stop = new AbortController()
  let now = 0
  const rest = restOf(stop.signal, { now: () => (now += 5) })
  await rest()
  const waiting = rest()
  stop.abort()
  await expect(waiting).rejects.toThrow("aborted")
  await expect(rest()).rejects.toThrow("aborted")
})

test("the music stops just before a landing, and the landing sounds with its picture or a moment after", async () => {
  const film = filmFor("juice")
  const [left] = await heard(film)
  const beat = 60 / film.bpm
  const land = 8 * beat
  expect(loudest(left, land - 0.12, land)).toBeLessThan(0.01)
  expect(loudest(left, land, land + 3 / film.fps)).toBeGreaterThan(0.2)
})

test("bars start where shots cut and things land, and the last chord has time to ring", () => {
  const film = heardOf(filmFor("juice"))
  const { bars, final, lands } = planOf(film)
  expect(bars.map(({ at }) => at)).toEqual(expect.arrayContaining([0, 4, 8, 10]))
  expect(lands).toEqual([8])
  expect(bars.at(-1)).toMatchObject({ at: final, kind: "final" })
  expect(film.end - final).toBeGreaterThan(3)
  expect(bars.reduce((sum, { beats }) => sum + beats, 0)).toBe(film.end)
})

test("only the strongest cuts are struck: a new crowd and the name, never two in a row", () => {
  const crowd = sampleActor({ clone: { n: 200, how: "wall", gap: 1, word: "", dress: 0 } })
  const word = { text: "HALO", place: "behind", size: 1, ink: "white" } as const
  const plain = { text: "", place: "none", size: 1, ink: "white" } as const
  const film = sampleFilm({
    shots: [
      sampleShot({ id: "a", word: plain }),
      sampleShot({ id: "b", word: plain }),
      sampleShot({ id: "c", word }),
      sampleShot({ id: "d", word: plain }),
      sampleShot({ id: "e", word: plain, actors: [crowd] }),
      sampleShot({ id: "f", word: plain, actors: [crowd] }),
      sampleShot({ id: "g", word: plain, actors: [crowd] }),
    ],
  })
  expect(heardOf(film).shots.flatMap(({ id, strong }) => (strong ? [id] : []))).toEqual(["c", "e"])
})

test("each fader turns down its own part, and a film without a score still has its moves", async () => {
  const quiet = await heard(filmFor("juice", { score: { ...filmFor("juice").score!, level: { music: 0, moves: 0 } } }))
  expect(loudest(quiet[0], 0, 60)).toBe(0)
  const { score: _, ...bare } = filmFor("juice")
  expect(loudest((await heard(bare))[0], 0, 60)).toBeGreaterThan(0.05)
})

test.each([
  { stops: {}, spins: [0, 2, 4, 6], lands: 3 },
  { stops: { freeze: 2 }, spins: [0], lands: null },
  { stops: { freeze: 2, thaw: 5 }, spins: [0, 5, 7], lands: 6 },
  { stops: { freeze: 3, thaw: 5 }, spins: [0, 2, 6], lands: 3 },
])("sounds follow what is seen with $stops", ({ stops, spins, lands }) => {
  const shotOf = (how: "spin" | "drop") => {
    const actor = sampleActor({ move: { how, amount: 1, every: 2 }, at: how === "drop" ? 2 : 0 })
    return heardOf(sampleFilm({ shots: [sampleShot({ beats: 8, actors: [actor], ...stops })] })).shots[0]!
  }
  expect(shotOf("spin").accents).toEqual(spins)
  const landing = shotOf("drop").landing
  if (lands === null) expect(landing).toBeNull()
  else expect(landing).toBeCloseTo(lands, 0)
})

const layered = (id: string, beats: number, sounds: FlatShot["sounds"] = []): FlatShot => ({
  id,
  beats,
  size: { w: 1920, h: 1080 },
  ground: null,
  layers: [],
  motion: {},
  camera: [],
  sounds,
})
const flatFilm = (sounds: FlatShot["sounds"], score: Film["score"] = undefined): Film<FilmShot> => {
  const { score: _, shots: __, ...film } = filmFor("none")
  const shown = [layered("one", 8, sounds), layered("two", 8, [{ at: 2, sound: "name", loud: 1 }])] as const
  return { ...film, shots: shown, ...(score === undefined ? {} : { score }) }
}
const secondsAt = (beat: number) => (beat * 60) / 127
const silent = { key: 0, music: "none", sounds: {} }
const power = (samples: Float32Array, from: number, to: number) => {
  const part = samples.subarray(Math.round(secondsAt(from) * rate), Math.round(secondsAt(to) * rate))
  return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / part.length)
}

test("a film of layers has its bed by itself, which holds its breath for a press and opens for the name", async () => {
  const [left] = (await performed(clickKit(), flatFilm([{ at: 5, sound: "click", loud: 1 }]), rest)).music
  const film = flatFilm([{ at: 5, sound: "click", loud: 1 }])
  expect(power(left, 4.8, 5.1)).toBeLessThan(power(left, 3.5, 4) * 0.7)
  expect(power(left, 10, 10.8)).toBeGreaterThan(power(left, 4.8, 5.1) * 2)
  expect(heardOf(film).music).toBe("calm")
  const quiet = await performed(clickKit(), { ...film, score: silent }, rest)
  expect(power(quiet.music[0], 0, 15)).toBeLessThan(1e-9)
})

test("each sound of a film of layers plays on its beat, as loud as it says, and at its own side", async () => {
  const named = ["click", "keys", "tick", "ding", "land", "drop", "pop", "swish", "glass", "hit", "breath", "rise"]
  const kit = clickKit()
  const play = async (cue: Partial<Cue>) => {
    const shown = [layered("one", 6, [{ at: 3, sound: "pop", loud: 1, ...cue }])] as const
    return (await performed(kit, { ...flatFilm([], silent), shots: shown }, rest)).moves
  }
  for (const sound of named) {
    const [left] = await play({ sound })
    expect(power(left, 0, 2.7), sound).toBeLessThan(1e-4)
    expect(power(left, 2.9, 4.5), sound).toBeGreaterThan(1e-4)
  }
  const [loud, soft, none] = [await play({}), await play({ loud: 0.3 }), await play({ loud: 0 })]
  expect(power(soft[0], 2.9, 4)).toBeLessThan(power(loud[0], 2.9, 4) * 0.5)
  expect(power(none[0], 2.9, 4)).toBeLessThan(1e-4)
  const [left, right] = await play({ pan: -0.7 })
  expect(power(left, 2.9, 3.4)).toBeGreaterThan(power(right, 2.9, 3.4) * 2)
  const keys = await play({ sound: "keys", each: [{ at: 3 }, { at: 5, low: true }] })
  expect(power(keys[0], 4.9, 5.4)).toBeGreaterThan(1e-4)
})

test("the music of one shot can be quieter or silent, and comes back in the next", async () => {
  const bedded = async (bed?: number) => {
    const shots = [
      layered("one", 6, []),
      { ...layered("two", 6, []), ...(bed === undefined ? {} : { bed }) },
      layered("three", 6, []),
    ] as const
    return (await performed(clickKit(), { ...flatFilm([]), shots }, rest)).music[0]
  }
  const [usual, soft, silence] = [await bedded(), await bedded(0.4), await bedded(0)]
  expect(power(soft, 7.5, 11.5)).toBeCloseTo(power(usual, 7.5, 11.5) * 0.4, 3)
  expect(power(silence, 7.5, 11.5)).toBeLessThan(power(usual, 7.5, 11.5) * 0.2)
  expect(power(silence, 13.5, 16)).toBeGreaterThan(power(usual, 13.5, 16) * 0.8)
})

test.each([24, 30, 60])("a press is heard with the picture that shows it, at %d pictures a second", async (fps) => {
  for (const beat of [0.35, 1.02, 2.6, 4.41]) {
    const shown = [layered("one", 6, [{ at: beat, sound: "click", loud: 1 }])] as const
    const film = { ...flatFilm([], silent), fps, shots: shown }
    const [left] = await mixOf(await performed(clickKit(), film, rest), film, rest)
    const most = loudest(left, 0, 60)
    const sounds = left.findIndex((value) => Math.abs(value) > most / 2) / rate
    const seen = Math.ceil(secondsAt(beat) * fps - 0.5) / fps
    expect(sounds - seen, `beat ${String(beat)}`).toBeGreaterThan(-0.002)
    expect(sounds - seen, `beat ${String(beat)}`).toBeLessThan(0.5 / fps + 0.006)
  }
})
