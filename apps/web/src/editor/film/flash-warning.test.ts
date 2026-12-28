import { expect, it } from "vitest"
import { filmShapeCopy } from "@/copy/film-shape-copy"
import { calmWish, flashesNow, momentsOf } from "./flash-warning"
import { filmOf, readFilm } from "@/film-read/read-film"
import { filmWith, shot } from "./testing/film-file"

it("counts a moment once when it flashes in several formats, and tells Aira when and where", () => {
  const moments = momentsOf([
    { shape: "wide", from: 90, to: 120 },
    { shape: "wide", from: 300, to: 330 },
    { shape: "tall", from: 60, to: 100 },
    { shape: "square", from: 330, to: 360 },
  ])
  expect(moments.map(({ from, to }) => [from, to])).toEqual([
    [60, 120],
    [300, 360],
  ])
  expect(filmShapeCopy.flashes(moments.length)).toMatch(/^Two moments flash fast/)
  const film = { ...filmOf(readFilm(filmWith(shot, shot)))!, bpm: 60, fps: 60 }
  expect(calmWish(moments, film, 3)).toContain(
    "0:01.0 to 0:02.0 in shot 1 (upright, wide); 0:05.0 to 0:06.0 in shot 2 (wide, square).",
  )
  expect(calmWish(moments.slice(0, 1), film, 1)).toContain("0:01.0 to 0:02.0 in shot 1.")
})

it("finds a flash again after the video was changed, names every shot it runs over, and forgets one whose shot is gone", () => {
  const made = { ...filmOf(readFilm(filmWith(shot, shot, shot)))!, bpm: 60, fps: 60 }
  const [one, two, three] = made.shots
  const long = 60 * one.beats
  const flashes = [{ shape: "wide" as const, from: long + 30, to: 2 * long + 30 }]
  const longer = { ...made, shots: [{ ...one, beats: one.beats * 2 }, two!, three!] as typeof made.shots }
  const moved = flashesNow(flashes, made, longer)
  expect(moved).toEqual([{ shape: "wide", from: 2 * long + 30, to: 3 * long + 30 }])
  expect(calmWish(momentsOf(moved), longer, 1)).toContain("in shots 2 to 3.")
  expect(flashesNow(flashes, made, { ...made, shots: [one, three!] })).toEqual([])
})
