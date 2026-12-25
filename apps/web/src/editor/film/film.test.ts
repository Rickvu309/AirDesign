import * as doom from "@airdesign/doom"
import { sampleDeck } from "@/samples/sample-slides"
import { describe, expect, it } from "vitest"
import { beatsOf, clockShown, frameAt, lengthOf, placeAt, rulerStep, shotAt, startOf, steppedBeat } from "./film-time"
import { lengthLimits, lengthWrites, tempoWrites } from "./film-writes"
import { filmOf, readFilm, sameFilm } from "./read-film"

const ink = `#${"0".repeat(6)}`
const picture = (letter: string) => letter.repeat(64)
const camera = { az: 0, el: 4, far: 4, mm: 50, x: 0, y: 0, roll: 0 }
const actor = {
  cast: "kite",
  form: "solid",
  clone: { n: 1, how: "one", gap: 1, word: "", dress: 0 },
  move: { how: "float", amount: 1, every: 2 },
  size: 1,
  turn: 0,
  tilt: 0,
  x: 0,
  y: 0,
  at: 0,
}
const shot = {
  beats: 4,
  actors: [actor],
  camera: { from: camera, to: camera, ease: "glide" },
  ground: ink,
  floor: true,
  word: { text: "", place: "none", size: 0.9, ink },
  light: { az: -38, el: 48, hard: 0.7 },
  sound: "hit",
}
const kite = { name: "Kite", from: { media: picture("a") }, made: { cut: picture("b") }, thick: 0.3, colors: [ink] }
const person = { kind: "person", id: "one" } as const

function edited(view: doom.Doom, writes: readonly object[]): doom.Doom {
  const landed = doom.applyEdit(view, {
    once: `edit-${String(view.rev)}`,
    author: person,
    writes: writes as readonly doom.Write[],
    rev: doom.rev(view.rev + 1),
  })
  if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
  return landed
}

function filmWith(...shots: readonly object[]): doom.Doom {
  const { doom: view } = doom.doomFromTree({
    name: "Kite",
    theme: doom.deckOf(sampleDeck.doom).theme,
    size: { w: 1920, h: 1080, product: "motion" },
    slides: shots.map(() => ({ children: [] })),
  })
  const frames = doom.slidesOf(view).flatMap((slide, index) => [
    { node: slide.id, prop: "name", value: `Shot ${String(index)}` },
    { node: `f:${String(index)}`, prop: "type", value: "frame" },
    { node: `f:${String(index)}`, prop: "parent", value: { id: slide.id, at: doom.orderKeyBetween(null, null) } },
    {
      node: `f:${String(index)}`,
      prop: "box",
      value: { x: 0, y: 0, w: 1920, h: 1080, rotation: 0, flipH: false, flipV: false },
    },
    { node: `f:${String(index)}`, prop: "origin", value: { block: doom.shotBlock, props: shots[index] } },
  ])
  return edited(view, [...frames, { node: deckOf(view), prop: "film.material.kite", value: kite }])
}

const deckOf = (view: doom.Doom) => doom.deckNode(view)!.id

describe("reading a film from its file", () => {
  it("gives the shots in the order of the slides, with their tempo and their pictures", () => {
    const view = edited(filmWith(shot, { ...shot, beats: 8 }), [
      { node: deckOf(filmWith(shot)), prop: "film.bpm", value: 124 },
    ])
    const film = filmOf(readFilm(view))!
    expect(film).toMatchObject({ shape: "16:9", bpm: 124, fps: 30 })
    expect(film.shots.map(({ beats }) => beats)).toEqual([4, 8])
    expect(film.material).toEqual([
      { id: "kite", from: { media: picture("a") }, made: { cut: picture("b") }, thick: 0.3, colors: [ink] },
    ])
  })

  it("has no film while the file has no shot", () => {
    expect(filmOf(readFilm(filmWith()))).toBeNull()
  })

  it("hands over every motion, camera ease, freeze and ready-made scene a file can hold", () => {
    const table = { ...actor, clone: { ...actor.clone, n: 40, how: "table" }, move: { ...actor.move, how: "melt" } }
    const set = { name: "leap", props: { many: 64, turn: -9 } }
    const snapped = { ...shot, actors: [table], camera: { ...shot.camera, ease: "snap" }, freeze: 3, set }
    expect(filmOf(readFilm(filmWith(snapped)))!.shots[0]).toMatchObject({
      actors: [{ clone: { how: "table" }, move: { how: "melt" } }],
      camera: { ease: "snap" },
      freeze: 3,
      set,
    })
  })

  it("hands over every form a shot can have, and the part of a video that plays", () => {
    const forms = ["solid", "cuts", "photo", "print", "world"]
    const view = filmWith({
      ...shot,
      actors: forms.map((form) => ({ ...actor, form, move: { ...actor.move, how: "still" } })),
    })
    const part = { ...kite, frames: { from: 3, to: 40 } }
    const film = filmOf(readFilm(edited(view, [{ node: deckOf(view), prop: "film.material.kite", value: part }])))!
    expect(film.shots[0].actors.map(({ form }) => form)).toEqual(forms)
    expect(film.material[0]!.frames).toEqual({ from: 3, to: 40 })
  })

  it("hands over a shot that only shows inside another, outside the film's own time", () => {
    const view = filmWith({ ...shot, beats: 8 }, shot)
    const read = readFilm(edited(view, [{ node: doom.slidesOf(view)[0]!.id, prop: "skipped", value: true }]))
    const film = filmOf(read)!
    expect(read.cuts.map(({ slide }) => slide)).toEqual([film.shots[0].id])
    expect(film.shots.map(({ beats, skipped }) => [beats, skipped])).toEqual([
      [4, undefined],
      [8, true],
    ])
    expect([beatsOf(film), lengthOf(film), shotAt(film, 500)]).toEqual([4, 60, 0])
  })

  it("keeps each shot it has read until that shot changes", () => {
    const view = filmWith(shot, shot)
    const was = readFilm(view)
    const longer = readFilm(edited(view, lengthWrites(was.cuts[1]!, 6)))
    expect(sameFilm(was, readFilm(view))).toBe(true)
    expect(sameFilm(was, longer)).toBe(false)
    expect(longer.cuts[0]).toBe(was.cuts[0])
    expect(longer.cuts[1]!.shot.beats).toBe(6)
  })
})

describe("changing a film", () => {
  it("shortens a shot together with what happens late in it", () => {
    const late = { ...shot, actors: [{ ...actor, at: 3.5 }], freeze: 4 }
    const view = filmWith(late)
    const kept = readFilm(edited(view, lengthWrites(readFilm(view).cuts[0]!, 2))).cuts[0]!.kept
    expect(kept).toMatchObject({ beats: 2, freeze: 2, actors: [{ at: 2 }] })
  })

  it("keeps half a beat, and never makes a short shot longer", () => {
    const [half, whole] = readFilm(filmWith({ ...shot, beats: 0.5 }, shot)).cuts
    expect([lengthLimits(half!).min, lengthLimits(whole!).min]).toEqual([0.5, 1])
    expect(lengthWrites(half!, 0.1)).toEqual([])
  })

  it("writes nothing for the length a shot has", () => {
    expect(lengthWrites(readFilm(filmWith(shot)).cuts[0]!, 4)).toEqual([])
  })

  it("holds the tempo between 60 and 190", () => {
    const view = filmWith(shot)
    const tempo = (bpm: number) => readFilm(edited(view, tempoWrites(view, bpm))).wide?.bpm
    expect([tempo(20), tempo(122.5), tempo(400)]).toEqual([60, 122.5, 190])
  })
})

describe("time in a film", () => {
  const film = filmOf(readFilm(filmWith(shot, { ...shot, beats: 2 }, shot)))!

  it("finds the shot under the playhead, at its first and last frame", () => {
    expect([0, 59, 60, 89, 90, 149, 500].map((frame) => shotAt(film, frame))).toEqual([0, 0, 1, 1, 2, 2, 2])
    expect([0, 1, 2].map((index) => startOf(film, index))).toEqual([0, 60, 90])
  })

  it("counts the first frame of a shot as that shot at every tempo", () => {
    for (let bpm = 60; bpm <= 190; bpm++) {
      const at = { ...film, bpm }
      expect([0, 1, 2].map((index) => shotAt(at, startOf(at, index)))).toEqual([0, 1, 2])
      expect([1, 2].map((index) => shotAt(at, startOf(at, index) - 1))).toEqual([0, 1])
    }
  })

  it("steps from beat to beat and stays in the film", () => {
    expect([steppedBeat(film, 0, 1), steppedBeat(film, 20, 1), steppedBeat(film, 20, -1)]).toEqual([15, 30, 15])
    expect([steppedBeat(film, 0, -1), steppedBeat(film, 149, 1)]).toEqual([0, 149])
  })

  it("finds the same moment of the same shot after the film changes", () => {
    const place = placeAt(film, 75)
    const [first, second, third] = film.shots
    const faster = { ...film, bpm: 240 }
    const longer = { ...film, shots: [{ ...first, beats: 8 }, second!, third!] as const }
    const shorter = { ...film, shots: [first, { ...second!, beats: 0.5 }, third!] as const }
    expect([film, faster, longer, shorter].map((each) => frameAt(each, place))).toEqual([75, 38, 135, 67])
    expect(frameAt({ ...film, shots: [first] }, place)).toBeNull()
  })

  it("walks through every beat and back at every tempo", () => {
    for (let bpm = 60; bpm <= 190; bpm++) {
      const at = { ...film, bpm }
      const beats = Array.from({ length: 9 }, (_, beat) => Math.round((beat * 1800) / bpm))
      const walk = (from: number, step: number) =>
        beats.slice(1).reduce((walked) => [...walked, steppedBeat(at, walked.at(-1)!, step)], [from])
      expect(walk(0, 1)).toEqual(beats)
      expect(walk(beats[8]!, -1)).toEqual([...beats].reverse())
    }
  })

  it("shows minutes, seconds and tenths", () => {
    expect([0, 95, 1950].map((frame) => clockShown(frame, 30))).toEqual(["0:00.0", "0:03.1", "1:05.0"])
  })

  it("numbers fewer beats when they are narrow", () => {
    expect([60, 14, 3].map((width) => rulerStep(width))).toEqual([1, 4, 16])
  })
})
