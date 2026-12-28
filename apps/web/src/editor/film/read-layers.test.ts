import * as doom from "@airdesign/doom"
import { layersShot } from "@airdesign/film/layers"
import { expect, it } from "vitest"
import { lengthWrites } from "./film-writes"
import { filmOf, type FilmRead, readFilm, sameFilm } from "@/film-read/read-film"
import { type KeptCuts, layersReader } from "@/film-read/read-layers"
import { edited, filmWith, layersWith, shot } from "./testing/film-file"

const reader = (kept: KeptCuts = new Map()) => layersReader(layersShot, doom.measureWith({}), kept)
const view = layersWith(layersWith(filmWith(shot), "first", 6), "second", 2)
const flatIn = (read: FilmRead, at: number) => {
  const cut = read.cuts[at]!
  if (!("directed" in cut)) throw new Error("not a shot of layers")
  return cut
}

it("puts shots of layers between photo shots, with their moves, their sound and the way they join", () => {
  const read = readFilm(view, reader())
  const film = filmOf(read)!
  expect(film.shots.map(({ id, beats }) => [id, beats])).toEqual([
    [doom.slidesOf(view)[0]!.id, 4],
    ["first:1", 6],
    ["second:1", 2],
  ])
  expect(flatIn(read, 1).shot.motion["first:2"]).toHaveLength(1)
  expect(flatIn(read, 2).shot.join).toMatchObject({ how: "fade", beats: 1 })
  expect(film.score!.sounds).toEqual({ [film.shots[0].id]: "hit", "first:1": "hit", "second:1": "hit" })
  expect(read.waits).toBe(false)
})

it("waits, instead of leaving shots out, until it can read layers", () => {
  const read = readFilm(view)
  expect(read.waits).toBe(true)
  expect(read.cuts).toHaveLength(1)
})

it("keeps each shot it has read until something in that shot, or in the one before it, changes", () => {
  const layers = reader()
  const was = readFilm(view, layers)
  expect(sameFilm(was, readFilm(view, layers))).toBe(true)
  const longer = readFilm(edited(view, lengthWrites(view, was.cuts[2]!, 3.3)), layers)
  expect(longer.cuts[1]).toBe(was.cuts[1])
  expect(longer.cuts[2]!.shot.beats).toBe(3.5)
  const moved = {
    node: "first:2",
    prop: "box",
    value: { x: 0, y: 0, w: 9, h: 9, rotation: 0, flipH: false, flipV: false },
  }
  const again = readFilm(view, layers)
  const after = readFilm(edited(view, [moved]), layers)
  expect(after.cuts[1]!.shot).not.toBe(again.cuts[1]!.shot)
  expect(after.cuts[2]!.shot).toBe(again.cuts[2]!.shot)
})

it("does not join a shot to a skipped one", () => {
  const skipped = readFilm(edited(view, [{ node: "first:1", prop: "skipped", value: true }]), reader())
  expect(skipped.cuts.map(({ slide }) => slide)).toEqual([doom.slidesOf(view)[0]!.id, "second:1"])
  expect(skipped.inner.map(({ slide }) => slide)).toEqual(["first:1"])
})

it("keeps the music calm when nobody chose any and every shot is made of layers", () => {
  const photo = { node: doom.slidesOf(view)[0]!.id, prop: "skipped", value: true }
  expect(filmOf(readFilm(view, reader()))!.score!.music).toBe("juice")
  expect(filmOf(readFilm(edited(view, [photo]), reader()))!.score!.music).toBe("calm")
})

it("makes a shot longer in the shape on screen, and leaves the film as it was made and its other shapes alone", () => {
  const looks = (x: number) => [{ at: 0, x, y: 540, w: 900 }]
  const timing = { beats: 6, camera: looks(960), shapes: { tall: { camera: looks(500) } } }
  const wide = edited(view, [{ node: "first:1", prop: "timing", value: timing }])
  const read = readFilm(doom.inShape(wide, "tall"), reader())
  const longer = edited(wide, lengthWrites(wide, read.cuts[1]!, 8))
  expect(doom.propOf(longer.nodes.get("first:1" as doom.NodeId), "timing")).toEqual({ ...timing, beats: 8 })
})
