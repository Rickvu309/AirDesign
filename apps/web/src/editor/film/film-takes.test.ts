import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { plainInks } from "./film-idea-art"
import { nameOf, roomForNew, takesFor, withTake } from "./film-takes"
import { lengthWrites, shotWrites } from "./film-writes"
import { filmOf, readFilm } from "@/film-read/read-film"
import { actor, edited, filmWith, shot, photoCuts } from "./testing/film-file"
import { gap, tilesIn } from "./use-room"

const [paper, ink] = plainInks
const thing = { name: "Kite", colors: [paper, ink] }
const cutOf = (view: doom.Doom) => photoCuts(view)[0]!
const rounds = Array.from({ length: 14 }, (_, round) => round)

describe("the takes of a shot", () => {
  it("are what plays and three others, each with its own name, on every round and every length", () => {
    for (const beats of [0.5, 1, 4, 64])
      for (const again of rounds) {
        const { kept } = cutOf(filmWith({ ...shot, beats }))
        const takes = takesFor(kept, thing, 3, again)
        expect(takes[0]!.shot).toEqual(kept)
        expect(new Set(takes.map(({ name }) => name)).size, String(again)).toBe(4)
        for (const take of takes) expect([nameOf(take.shot), take.shot.beats]).toEqual([take.name, beats])
      }
  })

  it("can each be saved and drawn, and keep the other three, also with as many actors as fit", () => {
    const others = Array.from({ length: 7 }, () => ({ ...actor, cast: "boat", at: 1 }))
    for (const from of [shot, { ...shot, actors: [actor, ...others] }])
      for (const again of rounds) {
        const view = filmWith(from)
        const cut = cutOf(view)
        const takes = takesFor(cut.kept, thing, 0, again)
        for (const index of [1, 2, 3]) {
          const saved = edited(view, shotWrites(cut, withTake(takes, index)!))
          expect(filmOf(readFilm(saved))).not.toBeNull()
          const back = takesFor(cutOf(saved).kept, thing, 0, 0)
          expect(back[0]!.shot).toEqual(takes[index]!.shot)
          expect(back[index]!.shot).toEqual(takes[0]!.shot)
          expect(back.map(({ name }) => name).toSorted()).toEqual(takes.map(({ name }) => name).toSorted())
        }
      }
  })

  it("last as long as the shot does now, however long they were when they were kept", () => {
    const view = filmWith({ ...shot, actors: [{ ...actor, at: 4 }], freeze: 4 })
    const cut = cutOf(view)
    const picked = edited(view, shotWrites(cut, withTake(takesFor(cut.kept, thing, 0, 0), 2)!))
    const short = edited(picked, lengthWrites(picked, cutOf(picked), 1))
    const back = withTake(takesFor(cutOf(short).kept, thing, 0, 0), 2)!
    expect(back).toMatchObject({ beats: 1, freeze: 1, actors: [{ at: 1 }] })
    expect(cutOf(edited(short, shotWrites(cutOf(short), back))).kept.beats).toBe(1)
  })

  it("fill up to four when fewer are kept, and change nothing when what plays is picked", () => {
    const { kept } = cutOf(filmWith({ ...shot, takes: [{ ...shot, ground: paper }] }))
    const takes = takesFor(kept, thing, 0, 0)
    expect(takes).toHaveLength(4)
    expect(takes[1]!.shot.ground).toBe(paper)
    expect(withTake(takes, 0)).toBeNull()
    expect(withTake(takes, 4)).toBeNull()
  })

  it("make room for new ones without pushing out what a person made, and never bring back the ones they replace", () => {
    let view = filmWith(shot)
    for (const again of rounds) {
      const cut = cutOf(view)
      const was = cut.kept.takes?.map(nameOf) ?? []
      const takes = takesFor(cut.kept, thing, 0, 1 + (again % 3))
      const own = takes.findIndex((take) => doom.sameValue(take.shot, cutOf(filmWith(shot)).kept))
      expect(own, String(again)).not.toBe(-1)
      expect(roomForNew(cut.kept, thing)).toBe(true)
      expect(takes.filter(({ name }, index) => index !== 0 && index !== own && was.includes(name))).toEqual([])
      view = edited(view, shotWrites(cut, withTake(takes, 3)!))
    }
    const { kept } = cutOf(filmWith(shot))
    const [, idea] = takesFor(kept, thing, 0, 0)
    const idle = idea!.shot
    for (const edited of [
      { ...idle, word: { ...idle.word, text: "Out now." } },
      { ...idle, word: { ...idle.word, line: "Out now." } },
      { ...idle, sound: "rise" },
      { ...idle, light: { ...idle.light, el: 20 } },
    ])
      expect(takesFor({ ...kept, takes: [edited] }, thing, 0, 1).map((take) => take.shot)).toContainEqual(edited)
    const mine = [0, 1, 2].map((tilt) => ({ ...shot, actors: [{ ...actor, tilt }] }))
    const full = cutOf(filmWith({ ...shot, takes: mine })).kept
    expect(roomForNew(full, thing)).toBe(false)
    expect(takesFor(full, thing, 0, 1)).toEqual(takesFor(full, thing, 0, 0))
  })

  it("keep the person's words, and use more than one ground", () => {
    const { kept } = cutOf(filmWith({ ...shot, word: { ...shot.word, text: "Out now.", line: "Today" } }))
    const takes = takesFor(kept, thing, 0, 0)
    for (const take of takes) expect(take.shot.word).toMatchObject({ text: "Out now.", line: "Today" })
    expect(new Set(takes.map((take) => take.shot.ground)).size).toBeGreaterThan(1)
  })

  it("stand two by two in a wide film and four abreast in a tall one, inside the room", () => {
    const room = { width: 1200, height: 600 }
    expect(tilesIn(room, 16 / 9).columns).toBe(2)
    expect(tilesIn(room, 9 / 16).columns).toBe(4)
    for (const ratio of [16 / 9, 1, 9 / 16]) {
      const { columns, width, height } = tilesIn(room, ratio)
      expect(columns * width + gap * (columns - 1)).toBeLessThanOrEqual(room.width)
      expect((4 / columns) * height + gap * (4 / columns - 1)).toBeLessThanOrEqual(room.height)
    }
  })
})
