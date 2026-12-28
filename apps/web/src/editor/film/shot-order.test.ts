import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { readFilm } from "@/film-read/read-film"
import { orderWrites, placeNear, startsWhile } from "./shot-order"
import { edited, filmWith, shot, photoCuts } from "./testing/film-file"

const beats = [4, 2, 8]
const namesOf = (view: doom.Doom) => photoCuts(view).map(({ name }) => name)

describe("a carried shot", () => {
  it("lands in the gap its front edge is nearest to, however long its neighbours are", () => {
    expect([-3, 0.9, 1.1, 5.9, 6.1, 40].map((start) => placeNear(beats, 1, start))).toEqual([0, 0, 0, 1, 1, 2])
    expect(placeNear(beats, 2, 0.5)).toBe(0)
    expect(placeNear([4], 0, 9)).toBe(0)
  })

  it("stays under the hand inside the film while the others make room", () => {
    expect(startsWhile(beats, 0, 7)).toEqual([7, 0, 2])
    expect(startsWhile(beats, 2, -5)).toEqual([8, 12, 0])
    expect(startsWhile(beats, 1, 99)).toEqual([0, 12, 4])
  })
})

describe("a new order", () => {
  const view = filmWith(shot, shot, shot)

  it("takes every place, and writes nothing for the place it has", () => {
    const { cuts } = readFilm(view)
    const ordered = (from: number, place: number) => namesOf(edited(view, orderWrites(view, cuts, from, place)))
    expect(ordered(0, 1)).toEqual(["Shot 1", "Shot 0", "Shot 2"])
    expect(ordered(0, 2)).toEqual(["Shot 1", "Shot 2", "Shot 0"])
    expect(ordered(2, 0)).toEqual(["Shot 2", "Shot 0", "Shot 1"])
    expect(orderWrites(view, cuts, 1, 1)).toEqual([])
  })

  it("steps past a shot that is only shown by a material", () => {
    const hidden = edited(view, [{ node: photoCuts(view)[1]!.slide, prop: "skipped", value: true }])
    const { cuts } = readFilm(hidden)
    expect(namesOf(edited(hidden, orderWrites(hidden, cuts, 0, 1)))).toEqual(["Shot 2", "Shot 0"])
    expect(namesOf(edited(hidden, orderWrites(hidden, cuts, 1, 0)))).toEqual(["Shot 2", "Shot 0"])
  })
})
