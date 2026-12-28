import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { beatsOf, clockShown, frameAt, lengthOf, placeAt, shotAt, startOf, steppedBeat } from "@/film-watch/film-time"
import { shotMemory } from "../film-time/index"
import { lengthWrites, roomIn } from "./film-writes"
import { filmOf, readFilm, sameFilm } from "@/film-read/read-film"
import { filmCopy } from "@/copy/film-copy"
import { isSong } from "@/lib/song-file"
import { musicLevel, musicWrites, songName, songWrites } from "../film-sound/index"
import { actor, deckOf, edited, filmWith, ink, kite, picture, shot, photoCuts } from "./testing/film-file"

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

  it("hands over a person's own song, and leaves a sound that belongs to one shot out of it", () => {
    const view = filmWith(shot)
    const own = { media: picture("c"), at: 0, gain: 1, name: "Launch", from: 12.5 }
    const sung = (tracks: Readonly<Record<string, object>>) =>
      filmOf(
        readFilm(
          edited(
            view,
            Object.entries(tracks).map(([id, value]) => ({ node: deckOf(view), prop: `film.track.${id}`, value })),
          ),
        ),
      )!.score!.song
    expect(sung({ song: own })).toMatchObject({ media: picture("c"), gain: 1, from: 12.5 })
    expect(sung({ said: { ...own, shot: "s:1" } })).toBeUndefined()
  })

  it("puts one song in the place of another, and taking it out leaves the sounds of the shots", () => {
    const view = filmWith(shot)
    const one = { media: picture("c"), at: 0, gain: 1, name: "One" }
    const held = edited(view, [
      { node: deckOf(view), prop: "film.track.old", value: one },
      { node: deckOf(view), prop: "film.track.said", value: { ...one, shot: "s:1" } },
    ])
    const tracks = (now: doom.Doom) =>
      Object.entries(doom.propOf(doom.deckNode(now), "film") ?? {})
        .filter(([key]) => key.startsWith("track."))
        .map(([key, track]) => [key, Object(track).name])
        .toSorted()
    const next = edited(held, songWrites(held, { ...one, name: "Two" }))
    expect(tracks(next)).toEqual([
      ["track.said", "One"],
      ["track.song", "Two"],
    ])
    expect(tracks(edited(next, songWrites(next, null)))).toEqual([["track.said", "One"]])
  })

  it("names a song after its file, and knows one by its type or its ending", () => {
    expect(songName("Acid_Jazz (final).mp3")).toBe("Acid Jazz (final)")
    expect(songName(".mp3")).toBe(filmCopy.sound.unnamed)
    expect(songName(`${"la ".repeat(60)}.wav`).length).toBeLessThanOrEqual(80)
    expect(isSong({ name: "launch", type: "audio/mpeg" })).toBe(true)
    expect(isSong({ name: "Launch.M4A", type: "" })).toBe(true)
    expect(isSong({ name: "launch.png", type: "image/png" })).toBe(false)
  })

  it("has no film while the file has no shot", () => {
    expect(filmOf(readFilm(filmWith()))).toBeNull()
  })

  it("hands over every motion, camera ease, freeze and ready-made scene a file can hold", () => {
    const table = { ...actor, clone: { ...actor.clone, n: 40, how: "table" }, move: { ...actor.move, how: "melt" } }
    const set = { name: "leap", props: { many: 64, turn: -9 } }
    const snapped = { ...shot, actors: [table], camera: { ...shot.camera, ease: "snap" }, freeze: 3, thaw: 3.5, set }
    expect(filmOf(readFilm(filmWith(snapped)))!.shots[0]).toMatchObject({
      actors: [{ clone: { how: "table" }, move: { how: "melt" } }],
      camera: { ease: "snap" },
      freeze: 3,
      thaw: 3.5,
      set,
    })
  })

  it("hands over every form a shot can have, the part of a video that plays, and a product's other photos", () => {
    const forms = ["solid", "cuts", "photo", "print", "world"]
    const view = filmWith({
      ...shot,
      actors: forms.map((form) => ({ ...actor, form, move: { ...actor.move, how: "still" } })),
    })
    const sides = [{ cut: "9".repeat(64), turn: 90 }]
    const part = { ...kite, frames: { from: 3, to: 40 }, sides }
    const changed = edited(view, [{ node: deckOf(view), prop: "film.material.kite", value: part }])
    const film = filmOf(readFilm(changed))!
    expect(photoCuts(changed)[0]!.shot.actors.map(({ form }) => form)).toEqual(forms)
    expect(film.material[0]!.frames).toEqual({ from: 3, to: 40 })
    expect(film.material[0]!.sides).toEqual(sides)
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
    const longer = readFilm(edited(view, lengthWrites(view, was.cuts[1]!, 6)))
    expect(sameFilm(was, readFilm(view))).toBe(true)
    expect(sameFilm(was, longer)).toBe(false)
    expect(longer.cuts[0]).toBe(was.cuts[0])
    expect(longer.cuts[1]!.shot.beats).toBe(6)
  })
})

describe("changing a film", () => {
  it("shortens a shot together with what happens late in it", () => {
    const late = { ...shot, actors: [{ ...actor, at: 3.5 }], freeze: 3, thaw: 4 }
    const view = filmWith(late)
    const kept = photoCuts(edited(view, lengthWrites(view, photoCuts(view)[0]!, 2)))[0]!.kept
    expect(kept).toMatchObject({ beats: 2, freeze: 1.5, thaw: 2, actors: [{ at: 1.75 }] })
  })

  it("takes a photo's stillness first, then its moves up to half as fast again, and leaves words time to be read", () => {
    const leastOf = (own: object) => {
      const view = filmWith(own)
      const [cut] = photoCuts(view)
      return roomIn(cut!, shotMemory().asMade(view, cut!.slide), 120)
    }
    expect(leastOf({ ...shot, beats: 8, actors: [{ ...actor, at: 3 }] })).toMatchObject({
      beats: 8,
      least: 3,
      still: 4,
    })
    expect(leastOf({ ...shot, beats: 8 }).least).toBe(1)
    const word = { ...shot.word, text: "Know where the shade falls first", place: "front" }
    expect(leastOf({ ...shot, beats: 8, word }).least).toBe(3)
  })

  it("keeps half a beat, and never makes a short shot longer", () => {
    const view = filmWith({ ...shot, beats: 0.5 }, shot)
    const [half, whole] = photoCuts(view)
    expect([half!, whole!].map((cut) => roomIn(cut, shotMemory().asMade(view, cut!.slide), 120).least)).toEqual([
      0.5, 1,
    ])
    expect(lengthWrites(view, half!, 0.1)).toEqual([])
  })

  it("writes nothing for the length a shot has", () => {
    expect(lengthWrites(filmWith(shot), photoCuts(filmWith(shot))[0]!, 4)).toEqual([])
  })

  it("turns the music off and on again, also in a film that was made without any", () => {
    const made = filmWith(shot)
    const heard = (view: doom.Doom) => musicLevel(filmOf(readFilm(view))!)
    const off = edited(made, musicWrites(made, 0))
    const none = edited(made, [{ node: deckOf(made), prop: "film.music", value: "none" }])
    expect([made, off, edited(off, musicWrites(off, 0.4))].map(heard)).toEqual([0.8, 0, 0.4])
    expect([none, edited(none, musicWrites(none, 0.8))].map(heard)).toEqual([0, 0.8])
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
})
