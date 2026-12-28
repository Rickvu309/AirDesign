import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { coral, teal } from "./testing/brand-art.js"
import { openFilm, photo } from "./testing/open-film.js"

const shot = `const shot = insert({ kind: "shot", name: "Ask", beats: 8, ground: "${coral}" })
  const wall = insert({ parent: shot, kind: "shape", shape: "rect", name: "Wall", fill: "${teal}", box: { x: 0, y: 0, w: 1920, h: 1080 } })
  const card = insert({ parent: shot, kind: "frame", name: "Card", fill: "${coral}", box: { x: 400, y: 300, w: 800, h: 400 } })
  const line = insert({ parent: card, kind: "text", name: "Line", text: "Find any number", size: 40, box: { x: 40, y: 40, w: 600, h: 60 } })
  animate({ target: card, at: 1, to: { x: -320 } })
  camera({ shot, moves: [{ at: 0, x: 960, y: 540, w: 1920 }] })
  ;({ shot, wall, card, line })`
const upright = "variables({ size: { w: 1080, h: 1920 } })"
const by = 1080 / 1920

const boxOf = (view: doom.Doom, id: string) => doom.propOf(view.nodes.get(id as doom.NodeId), "box")

it("takes the shots along when a film that is being made changes its shape", async () => {
  const { landed, fold } = await openFilm()
  const { result, runId } = await landed(shot)
  const answer = await landed(upright, runId)
  expect(answer.result).toMatchObject({ size: { w: 1080, h: 1920 } })
  expect(JSON.stringify(answer)).toContain("came along: 1 shot")
  const now = fold()
  expect(boxOf(now, result.wall)).toMatchObject({ x: 0, y: 0, w: 1080, h: 1920 })
  expect(boxOf(now, result.card)).toMatchObject({ x: 400 * by, y: 960 - 240 * by, w: 800 * by, h: 400 * by })
  expect(boxOf(now, result.line)).toMatchObject({ x: 40 * by, y: 40 * by })
  expect(doom.propOf(now.nodes.get(result.line), "text")?.spans[0]?.size).toBe(40 * by)
  expect(doom.propOf(now.nodes.get(result.card), "motion")?.moves[0]?.to).toEqual({ x: -320 * by })
  expect(doom.propOf(now.nodes.get(result.shot), "timing")?.camera).toMatchObject([{ x: 540, y: 960, w: 1080 }])
  expect(doom.shapesIn(now)).toEqual([])
})

it("leaves a shot that was already drawn for the new shape where it is", async () => {
  const { landed, fold } = await openFilm()
  const { result, runId } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const top = insert({ parent: shot, kind: "shape", shape: "rect", box: { x: 90, y: 200, w: 900, h: 500 } })
    const low = insert({ parent: shot, kind: "shape", shape: "rect", box: { x: 90, y: 1300, w: 900, h: 400 } })
    ;({ top, low })`)
  await landed(upright, runId)
  expect(boxOf(fold(), result.top)).toMatchObject({ x: 90, y: 200, w: 900, h: 500 })
  expect(boxOf(fold(), result.low)).toMatchObject({ x: 90, y: 1300, w: 900, h: 400 })
})

it("keeps what a frame over the whole picture holds in its place", async () => {
  const { landed, fold } = await openFilm()
  const { result, runId } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const all = insert({ parent: shot, kind: "frame", box: { x: 0, y: 0, w: 1920, h: 1080 } })
    const card = insert({ parent: all, kind: "shape", shape: "rect", box: { x: 460, y: 340, w: 1000, h: 400 } })
    ;({ all, card })`)
  await landed(upright, runId)
  expect(boxOf(fold(), result.all)).toMatchObject({ x: 0, y: 0, w: 1080, h: 1920 })
  expect(boxOf(fold(), result.card)).toMatchObject({ x: 460 * by, y: 960 - 200 * by, w: 1000 * by, h: 400 * by })
})

it("fills the new shape with a shot of a photo", async () => {
  const { landed, fold } = await openFilm()
  const { result, runId } = await landed(`${photo}insert({ kind: "shot", photo })`)
  await landed(upright, runId)
  const frame = doom.descendantsOf(fold(), result as doom.NodeId)[0]!
  expect(boxOf(fold(), frame.id)).toMatchObject({ x: 0, y: 0, w: 1080, h: 1920 })
})

it("changes the shape and lays the next shot out in one call", async () => {
  const { landed, fold } = await openFilm()
  const { runId } = await landed(shot)
  const { result } = await landed(
    `${upright}\nconst next = insert({ kind: "shot", beats: 4 })
    insert({ parent: next, kind: "shape", shape: "rect", box: { x: 90, y: 1300, w: 900, h: 400 } })`,
    runId,
  )
  expect(boxOf(fold(), result)).toMatchObject({ x: 90, y: 1300, w: 900, h: 400 })
})

it("keeps the shape of a film that an earlier run made", async () => {
  const { landed, run, fold } = await openFilm()
  await landed(shot)
  const { runId } = await landed("get()")
  const answer = await run(upright, runId)
  expect(answer.note).toContain("A film that is finished keeps its size")
  expect(doom.deckOf(fold()).size).toMatchObject({ w: 1920, h: 1080 })
})

it("keeps the shape once another one is laid out beside it", async () => {
  const { landed, run } = await openFilm()
  const { result, runId } = await landed(shot)
  await landed(`format({ to: "1:1" })\nupdate({ target: "${result.card}", box: { x: 10, y: 10 } })`, runId)
  expect((await run(upright, runId)).note).toContain("Lay the shots out again beside")
})

it("keeps a wipe, a wall inside a frame and a glow over the whole picture whole", async () => {
  const { landed, fold } = await openFilm()
  const { result, runId } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const glow = insert({ parent: shot, kind: "shape", shape: "ellipse", box: { x: -240, y: -660, w: 2400, h: 2400 } })
    const all = insert({ parent: shot, kind: "frame", box: { x: 0, y: 0, w: 1920, h: 1080 } })
    const wall = insert({ parent: all, kind: "shape", shape: "rect", box: { x: 0, y: 0, w: 1920, h: 1080 } })
    const card = insert({ parent: all, kind: "shape", shape: "rect", box: { x: 460, y: 340, w: 1000, h: 400 } })
    animate({ target: all, at: 1, from: { y: 1080 } })
    ;({ glow, all, wall, card })`)
  await landed(upright, runId)
  const now = fold()
  expect(boxOf(now, result.wall)).toMatchObject({ x: 0, y: 0, w: 1080, h: 1920 })
  expect(boxOf(now, result.card)).toMatchObject({ x: 460 * by, y: 960 - 200 * by })
  expect(doom.propOf(now.nodes.get(result.all), "motion")?.moves[0]?.from).toMatchObject({ y: 1920 })
  const { x, y, w, h } = boxOf(now, result.glow)!
  expect(w).toBeCloseTo(h)
  expect([x <= 0, y <= 0, x + w >= 1080, y + h >= 1920]).toEqual([true, true, true, true])
})

it("lays a wide shot out again although a layer waits below the picture", async () => {
  const { landed, fold } = await openFilm()
  const { result, runId } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const card = insert({ parent: shot, kind: "shape", shape: "rect", box: { x: 560, y: 300, w: 800, h: 400 } })
    const toast = insert({ parent: shot, kind: "shape", shape: "rect", box: { x: 760, y: 1120, w: 400, h: 100 } })
    animate({ target: toast, at: 2, to: { y: -300 } })
    ;({ card, toast })`)
  await landed(upright, runId)
  expect(boxOf(fold(), result.card)).toMatchObject({ x: 560 * by, w: 800 * by })
})

it("knows a shot that was drawn for a square picture", async () => {
  const { landed, fold } = await openFilm()
  const { result, runId } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    insert({ parent: shot, kind: "shape", shape: "rect", box: { x: 90, y: 90, w: 900, h: 900 } })`)
  await landed("variables({ size: { w: 1080, h: 1080 } })", runId)
  expect(boxOf(fold(), result)).toMatchObject({ x: 90, y: 90, w: 900, h: 900 })
})
