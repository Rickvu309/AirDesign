import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { openFilm } from "./testing/open-film.js"

const box = (x: number, y: number, w: number, h: number) =>
  `kind: "shape", shape: "rect", box: ${JSON.stringify({ x, y, w, h })}`
const shot = `const shot = insert({ kind: "shot", name: "Ask", beats: 8 })
  const card = insert({ parent: shot, kind: "frame", box: { x: 400, y: 300, w: 800, h: 400 } })
  const send = insert({ parent: card, ${box(600, 300, 100, 40)} })
  const hand = insert({ parent: shot, ${box(1500, 900, 40, 40)} })
`
const next = `const next = insert({ kind: "shot", name: "Plan", beats: 6 })
  const plan = insert({ parent: next, ${box(200, 200, 900, 600)} })
  const list = insert({ parent: next, ${box(1200, 200, 300, 600)} })
`
const movesOf = (view: doom.Doom, id: string) => doom.propOf(view.nodes.get(id as doom.NodeId), "motion")?.moves

it("puts a shot before another, and turns a layer by either word", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}${next}
    insert({ kind: "shot", name: "First", before: shot })
    const last = insert({ kind: "shot", name: "Last" })
    move({ target: last, before: next })
    update({ target: hand, rotate: 8 })
    insert({ parent: next, ${box(0, 0, 50, 50)}, name: "Turned", rotate: 5 })
    animate({ target: hand, to: { rotation: 20, color: "accent2" } })
    const line = insert({ parent: next, kind: "line", stroke: "accent1", strokeWidth: 4, box: { x: 100, y: 100, w: 300, h: 0 } })
    animate({ target: line, to: { color: "accent2" } })
    ;({ names: get().shots.map(({ name }) => name), hand, line })`)
  expect(result.names).toEqual(["First", "Ask", "Last", "Plan"])
  expect(doom.propOf(fold().nodes.get(result.hand), "box")?.rotation).toBe(8)
  expect([...fold().nodes.values()].find((node) => doom.propOf(node, "name") === "Turned")).toMatchObject({
    box: { rotation: 5 },
  })
  expect(movesOf(fold(), result.hand)).toMatchObject([{ to: { rotate: 20, fill: { var: "accent2" } } }])
  expect(movesOf(fold(), result.line)).toMatchObject([{ to: { stroke: { var: "accent2" } } }])
  const { run } = await openFilm()
  const { note } = await run(`${shot}insert({ kind: "shot", before: card })`)
  expect(String(note)).toContain("Name the shot that this one goes before")
})

it("lets words that change roll by themselves, and says so when a parting was asked for", async () => {
  const { landed, fold } = await openFilm()
  const { result, note } = await landed(`${shot}
    const line = insert({ parent: shot, kind: "text", text: "Open", box: { x: 0, y: 0, w: 300, h: 80 } })
    animate({ target: line, at: 1, by: "letter", every: 0.1, to: { text: "Closed" } })
    ;({ line })`)
  expect(movesOf(fold(), result.line)).toMatchObject([{ at: 1, to: { text: "Closed" } }])
  expect(movesOf(fold(), result.line)?.[0]).not.toHaveProperty("by")
  expect(note).toContain("so by was left out")
})

const scene = (pointer: string) => `const shot = insert({ kind: "shot", name: "Drag", beats: 8, ground: "background" })
  const tree = insert({ parent: shot, kind: "shape", shape: "ellipse", name: "Tree", box: { x: 340, y: 270, w: 290, h: 290 } })
  const hours = insert({ parent: shot, kind: "text", name: "Hours", text: "8 hours", box: { x: 340, y: 700, w: 500, h: 120 } })
  const top = insert({ parent: shot, kind: "shape", shape: "rect", name: "${pointer}", box: { x: 500, y: 420, w: 90, h: 104 } })
`

it("counts from a number said with the words of the design, and not with other words", async () => {
  const { landed, run, fold } = await openFilm()
  const { result } = await landed(`${scene("Pointer")}
    animate({ target: hours, at: 1, for: 2, from: { count: "2 hours" } })
    animate({ target: hours, at: 4, for: 2, to: { count: "1 hour" } })
    ;({ hours })`)
  const moves = doom.propOf(fold().nodes.get(result.hours), "motion")?.moves ?? []
  expect(moves.map(({ from, to }) => from?.count ?? to?.count)).toEqual([2, 1])
  for (const said of ["2 days", "2k hours", "2 or 3 hours"])
    expect((await run(`animate({ target: "${result.hours}", at: 1, from: { count: "${said}" } })`)).field).toBe(
      "from.count",
    )
})

it("takes show beside hide without a beat as there from the start", async () => {
  const { landed, fold } = await openFilm()
  const { result, note } = await landed(`${scene("Pointer")}
    animate({ target: top, show: true, hide: 5 })
    ;({ top })`)
  expect(doom.propOf(fold().nodes.get(result.top), "motion")?.moves).toEqual([
    { id: 1, at: 5, for: 0, feel: "cut", to: { opacity: 0 } },
  ])
  expect(note).toContain("from the start of its shot")
})

it("says which way a count of 0 goes beside a larger number, and how to turn it", async () => {
  const { landed, fold } = await openFilm()
  const { result, note } = await landed(`${scene("Pointer")}
    animate({ target: hours, at: 1, for: 2, count: "0" })
    ;({ hours })`)
  expect(movesOf(fold(), result.hours)).toMatchObject([{ to: { count: 0 } }])
  expect(note).toContain("To count up from 0 to 8, write count: true.")
})
