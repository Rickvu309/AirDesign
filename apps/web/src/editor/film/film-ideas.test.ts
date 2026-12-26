import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { plainInks } from "./film-idea-art"
import { type IdeaGroup, ideasFor } from "./film-ideas"
import { filmOf, readFilm } from "./read-film"
import { edited, filmWith, shot } from "./testing/film-file"
import { shotWrites } from "./film-writes"

const [paper, ink] = plainInks
const thing = { name: "Kite", colors: [paper] }
const groups = ["animate", "around", "clone", "camera"] as const satisfies readonly IdeaGroup[]
const first = readFilm(filmWith(shot)).cuts[0]!.kept
const every = (from: doom.FilmShot) =>
  groups.flatMap((group) => ideasFor(group, from, thing).map((idea) => ({ group, ...idea })))

describe("the choices for a shot", () => {
  it("can each be saved and drawn, also on top of any other", () => {
    const view = filmWith(shot)
    const cut = readFilm(view).cuts[0]!
    for (const { shot: made } of every(first))
      for (const { group, name, shot: twice } of every(made)) {
        const film = filmOf(readFilm(edited(view, shotWrites(cut, twice))))!
        expect(film.shots[0].actors.length, `${group} ${name}`).toBe(twice.actors.length)
      }
  })

  it("shows a choice as made once it is, and does nothing when it is made again", () => {
    for (const { group, name, shot: made } of every(first)) {
      const again = ideasFor(group, made, thing).find((idea) => idea.name === name)
      if (again !== undefined) expect(doom.sameValue(again.shot, made), `${group} ${name}`).toBe(true)
    }
  })

  it("keeps the length, the ground and the thing itself", () => {
    const long = { ...first, beats: 12, ground: paper }
    for (const { shot: made } of every(long))
      expect([made.beats, made.ground, made.actors[0]!.cast]).toEqual([12, paper, "kite"])
  })

  it("takes the place of a ready-made scene, which would move the thing and the camera itself", () => {
    for (const { shot: made } of every({ ...first, set: { name: "leap", props: { many: 40 } } }))
      expect(made.set).toBeUndefined()
  })

  it("can be saved on the longest shot, and on one with as many actors as fit", () => {
    const boat = { ...first.actors[0]!, cast: "boat", at: 1 }
    const full = { ...first, beats: 64, actors: [first.actors[0]!, ...Array.from({ length: 7 }, () => boat)] }
    const view = filmWith(full)
    const cut = readFilm(view).cuts[0]!
    for (const { shot: made } of every(full)) {
      expect(readFilm(edited(view, shotWrites(cut, made))).cuts[0]!.kept.beats).toBe(64)
      expect(made.actors.filter(({ cast }) => cast === "boat")).toHaveLength(7)
    }
  })

  it("keeps the person's own words, and writes them so they can be read", () => {
    const words = (from: doom.FilmShot) =>
      ideasFor("around", from, thing).find(({ name }) => name === "behind")!.shot.word
    expect(words(first)).toMatchObject({ text: "KITE", place: "behind" })
    const own = { ...first, ground: paper, word: { ...first.word, text: "Out now.", ink: paper } }
    expect(words(own)).toMatchObject({ text: "Out now.", ink })
    for (const { shot: made } of every(own)) expect(words(made).text).toBe("Out now.")
  })
})
