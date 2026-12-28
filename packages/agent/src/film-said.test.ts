import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { openFilm } from "./testing/open-film.js"

const box = (x: number, y: number, w: number, h: number) => JSON.stringify({ x, y, w, h })
const rect = (name: string, x: number) =>
  `insert({ parent: shot, kind: "shape", shape: "rect", name: "${name}", box: ${box(x, 300, 200, 100)} })`
const text = (name: string, words: string) =>
  `insert({ parent: shot, kind: "text", name: "${name}", text: "${words}", box: ${box(200, 700, 600, 100)} })`
const hex = (digits: string) => `#${digits}`
const opened = `const shot = insert({ kind: "shot", name: "Ask", beats: 12, ground: "${hex("fff")}" })
  const card = ${rect("Card", 400)}
  const send = ${rect("Send", 900)}
`
const movesOf = (view: doom.Doom, id: string) => doom.propOf(view.nodes.get(id as doom.NodeId), "motion")?.moves
const count = (from: number) => ({ from: { count: from } })

it("reads colours of three and four digits, and a fill that is transparent", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${opened}
    update({ target: card, fill: "transparent", stroke: "${hex("1a2")}" })
    animate({ target: send, at: 1, to: { fill: "${hex("f80")}" } })
    const words = ${text("Note", hex("fff"))}
    ;({ shot, card, send, words })`)
  const held = (id: string) => fold().nodes.get(id as doom.NodeId)!
  expect(doom.propOf(held(result.shot), "fills")).toMatchObject([{ color: hex("ffffff") }])
  expect(doom.propOf(held(result.card), "fills")).toEqual([])
  expect(doom.propOf(held(result.card), "strokes") ?? doom.propOf(held(result.card), "stroke")).toBeDefined()
  expect(movesOf(fold(), result.send)?.[0]?.to).toEqual({ fill: hex("ff8800") })
  expect(doom.propOf(held(result.words), "text")?.chars).toBe(hex("fff"))
})

it("counts to what the design shows, runs a time down to zero, and goes to any other number", async () => {
  const { landed, fold } = await openFilm()
  for (const [words, given, expected] of [
    ["9:45", `"9:45"`, { to: { count: 0 } }],
    ["0:00", `"9:45"`, count(585)],
    ["1,904 people", `"1,904"`, count(0)],
    ["18.500.000 đ", `"18.500.000 đ"`, count(0)],
    ["12", "40", { to: { count: 40 } }],
  ] as const) {
    const { result } = await landed(`const shot = insert({ kind: "shot", beats: 12 })
      const words = ${text("Count", words)}
      animate({ target: words, at: 1, for: 3, feel: "even", count: ${given} })
      words`)
    expect(movesOf(fold(), result), words).toMatchObject([expected])
  }
})

it("takes the side of a reveal inside from, and says when two sides are given", async () => {
  const { landed, run, fold } = await openFilm()
  const { result } = await landed(`${opened}
    animate({ target: card, at: 1, from: { reveal: 0, side: "left" } })
    card`)
  expect(movesOf(fold(), result)).toMatchObject([{ side: "left", from: { reveal: 0 } }])
  const { note } = await run(`animate({ target: "${result}", at: 6, side: "top", from: { reveal: 0, side: "left" } })`)
  expect(note).toContain("Say side once")
})

it("finds a layer by its name, and lists the ones that share it", async () => {
  const { landed, run, fold } = await openFilm()
  const { result } = await landed(`${opened}
    animate({ target: "Send", after: animate({ target: "Card", at: 1, to: { x: 10 } }), to: { x: 20 } })
    move({ target: "Card", above: "Send" })
    const above = get({ target: "Ask" }).children
    move({ target: "Card", under: "Send" })
    ;({ card, send, above, under: get({ target: shot }).children, read: get({ target: "Card" }).id })`)
  expect(result.above).toEqual([result.send, result.card])
  expect(result.under).toEqual([result.card, result.send])
  expect(result.read).toBe(result.card)
  expect(movesOf(fold(), result.send)).toMatchObject([{ after: { layer: result.card, move: 1 } }])
  const twin = await landed(`const shot = insert({ kind: "shot", name: "Next", beats: 4 })
    ${rect("Card", 100)}`)
  const { ok, note } = await run(`get({ target: "Card" })`)
  expect(ok).toBe(false)
  expect(note).toContain(result.card)
  expect(note).toContain(twin.result)
})

it("shows and hides in one call, and tells of a second move that does what the first does", async () => {
  const { landed, fold } = await openFilm()
  const { result, note } = await landed(`${opened}
    const both = animate({ target: card, show: 2, hide: 6 })
    animate({ target: send, at: 1, for: 2, to: { opacity: 0.5 } })
    ;({ card, send, both })`)
  expect(note).not.toContain("already changes")
  expect(result.both).toHaveLength(2)
  expect(movesOf(fold(), result.card)).toMatchObject([
    { at: 2, from: { opacity: 0 } },
    { at: 6, to: { opacity: 0 } },
  ])
  const again = await landed(`animate({ target: "Send", at: 2, for: 2, to: { opacity: 1 } })`)
  expect(JSON.stringify(again)).toContain("already changes opacity in move 1")
})

it("resizes a drawing with all its parts, also one that was cut at its edge", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", beats: 4 })
    const { id } = draw({ parent: shot, name: "Tree", box: ${box(0, 0, 1000, 1000)}, svg: '<svg viewBox="0 0 100 100"><g id="Leaf"><path d="M50 10H60V90Z" fill="accent1"/></g><path d="M70 20H140V50Z" fill="accent1"/></svg>' })
    const before = get({ target: id }).nodes.map(({ box }) => box)
    const { w, h } = before[0]
    update({ target: id, box: { w: w / 2, h: h / 2 } })
    ;({ before, after: get({ target: id }).nodes.map(({ box }) => box) })`)
  for (const [at, { w, h }] of result.before.entries()) {
    expect(Math.abs(result.after[at].w - w / 2), String(at)).toBeLessThanOrEqual(1)
    expect(Math.abs(result.after[at].h - h / 2), String(at)).toBeLessThanOrEqual(1)
  }
})
