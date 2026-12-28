import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { filmShapeCopy } from "@/copy/film-shape-copy"
import { calmWish, momentsOf, sameVideo } from "./flash-warning"
import { filmOf, readFilm } from "@/film-read/read-film"
import { edited, filmWith, shot } from "./testing/film-file"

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

it("holds a warning while the video is as it was made, and lets it go once a person changed something", () => {
  const made = filmWith(shot, shot)
  const [one, two] = doom.slidesOf(made)
  const lasts = (view: doom.Doom, beats: number) =>
    edited(view, [{ node: "f:0", prop: "origin", value: { block: doom.shotBlock, props: { ...shot, beats } } }])
  const changed = lasts(made, 6)
  expect(sameVideo(made, made)).toBe(true)
  expect(sameVideo(made, edited(made, [{ node: one!.id, prop: "name", value: "Start" }]))).toBe(true)
  expect(sameVideo(made, changed)).toBe(false)
  expect(sameVideo(made, lasts(changed, shot.beats))).toBe(true)
  expect(sameVideo(made, edited(made, [{ node: two!.id, prop: "parent", value: null }]))).toBe(false)
})
