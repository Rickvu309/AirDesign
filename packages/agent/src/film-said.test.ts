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
  expect(again.note).toContain("already changes opacity in move 1")
  expect(again.note).not.toContain("Change one with update")
})

it("tells once of many layers whose moves meet, each with its two moves", async () => {
  const { landed } = await openFilm()
  const { result, note } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const rows = [100, 300, 500].map((y) => insert({ parent: shot, kind: "text", text: "Hi", box: { x: 100, y, w: 900, h: 100 } }))
    animate({ targets: rows, at: 1, to: { y: 0 } })
    animate({ targets: rows, at: 1, to: { y: 40 } })
    rows`)
  expect(note.split("already changes")).toHaveLength(2)
  expect(note).toContain(`The same goes for ${result[1]} (moves 1 and 2), ${result[2]} (moves 1 and 2).`)
})

it("gives bold words plain with their weight, and keeps the weight when they are rewritten", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    insert({ parent: shot, kind: "text", text: "Close orders", weight: "Bold", box: { x: 100, y: 100, w: 900, h: 100 } })
    insert({ parent: shot, kind: "text", text: "Now **open**", box: { x: 100, y: 300, w: 900, h: 100 } })
    const words = () => get({ target: shot }).nodes.map(({ text, weight }) => [text, weight ?? null])
    const before = words()
    for (const { id, text } of get({ target: shot }).nodes) if (text === "Close orders") update({ target: id, text: "Start the bake" })
    ;({ before, after: words() })`)
  expect(result.before).toEqual([
    ["Close orders", "Bold"],
    ["Now **open**", null],
  ])
  expect(result.after).toEqual([
    ["Start the bake", "Bold"],
    ["Now **open**", null],
  ])
})

it("resizes a drawing with all its parts, also one that was cut at its edge", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", beats: 4 })
    const { id } = draw({ parent: shot, name: "Tree", box: ${box(0, 0, 1000, 1000)}, svg: '<svg viewBox="0 0 100 100"><g id="Leaf"><path d="M50 10H60V90Z" fill="accent1"/></g><path d="M70 20H140V50Z" fill="accent1"/></svg>' })
    const before = get({ target: id }).nodes.map(({ box }) => box)
    const { w, h } = before[0]
    update({ target: id, box: { w: w / 2, h: h / 2 } })
    ;({ before, after: get({ target: id }).nodes.map(({ box }) => box) })`)
  expect([result.before[0].w, result.before[0].h]).toEqual([1000, 1000])
  for (const [at, { w, h }] of result.before.entries()) {
    expect(Math.abs(result.after[at].w - w / 2), String(at)).toBeLessThanOrEqual(1)
    expect(Math.abs(result.after[at].h - h / 2), String(at)).toBeLessThanOrEqual(1)
  }
})

it("counts the number of the design, however it is written", async () => {
  const { fold, landed } = await openFilm()
  const count = async (words: string, more: string) => {
    const { result } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
      const line = insert({ parent: shot, kind: "text", text: ${JSON.stringify(words)}, box: ${box(100, 100, 900, 200)} })
      animate({ target: line, at: 1, for: 2, ${more} })
      line`)
    const [move] = movesOf(fold(), result) ?? []
    return { from: move?.from, to: move?.to }
  }
  const upTo = { from: { count: 0 }, to: undefined }
  expect(await count("100", "count: 0")).toEqual({ from: undefined, to: { count: 0 } })
  expect(await count("1.904 đ", "count: 1904")).toEqual(upTo)
  expect(await count("1.904 đ", 'count: "1.904"')).toEqual(upTo)
  expect(await count("2,5 km", "count: 2.5")).toEqual(upTo)
  expect(await count("1,904 letters", 'count: "1,904"')).toEqual(upTo)
  expect(await count("$1.9M", 'count: "$1.9M"')).toEqual(upTo)
  expect(await count("+12%", 'count: "+12%"')).toEqual(upTo)
  expect(await count("1,904 USD", 'count: "1,904 USD"')).toEqual(upTo)
  expect(await count("2,5 km", 'count: "3,5"')).toEqual({ from: undefined, to: { count: 3.5 } })
  expect(await count("0 of 12", "count: 12")).toEqual({ from: undefined, to: { count: 12 } })
  expect(await count("0/12", "count: 12")).toEqual({ from: undefined, to: { count: 12 } })
  expect(await count("6:28", 'count: "7:00"')).toEqual({ from: undefined, to: { count: 420 } })
})

it("says which number counts when a text holds two", async () => {
  const { landed, run } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    insert({ parent: shot, kind: "text", text: "Q3 1,904", box: ${box(100, 100, 900, 200)} })`)
  expect(JSON.stringify(await run(`animate({ target: "${result}", at: 1, count: 1904 })`))).toContain(
    "The first number of a text counts, and here that is 3.",
  )
})

it("changes and takes out the count of a move, and leaves the rest of it", async () => {
  const { fold, landed } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const line = insert({ parent: shot, kind: "text", text: "100", box: ${box(100, 100, 900, 200)} })
    animate({ target: line, at: 1, for: 2, from: { opacity: 0 }, count: 100 })`)
  const target = JSON.stringify(result)
  await landed(`animate({ target: ${target}, count: 40 })`)
  expect(movesOf(fold(), result.layer)).toMatchObject([{ from: { opacity: 0 }, to: { count: 40 } }])
  expect(movesOf(fold(), result.layer)?.[0]?.from).not.toHaveProperty("count")
  await landed(`animate({ target: ${target}, count: null })`)
  const [move] = movesOf(fold(), result.layer) ?? []
  expect([move?.from, move?.to]).toEqual([{ opacity: 0 }, undefined])
})

it("keeps after and before of a move as they were, and refuses a place that is no layer", async () => {
  const { landed, run } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const card = insert({ parent: shot, kind: "frame", box: ${box(0, 0, 900, 900)} })
    const [low, high, loose] = [insert({ parent: card, kind: "text", text: "Low", box: ${box(0, 0, 300, 90)} }), insert({ parent: card, kind: "text", text: "High", box: ${box(0, 100, 300, 90)} }), insert({ parent: shot, kind: "text", text: "Loose", box: ${box(0, 200, 300, 90)} })]
    move({ target: high, after: null, before: low })
    move({ target: loose, above: low })
    ;({ named: [high, low, loose], order: get({ target: card }).children })`)
  expect(result.order).toEqual(result.named)
  for (const name of ["above", "under"])
    expect(JSON.stringify(await run(`move({ target: "${result.named[2]}", ${name}: null })`))).toContain(
      `Give the layer that this one goes ${name}.`,
    )
})

it("shows and hides in one call only when it goes later than it comes", async () => {
  const { landed, run } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    insert({ parent: shot, kind: "text", text: "Hi", box: ${box(100, 100, 900, 200)} })`)
  expect(JSON.stringify(await run(`animate({ target: "${result}", show: 3, hide: 3 })`))).toContain(
    "It shows on beat 3, so it goes on a later one.",
  )
})

it("takes every common spelling of a weight, in a layer and in a move", async () => {
  const { fold, landed } = await openFilm()
  const said = ["Semi Bold", "semibold", "semi-bold", "Demi Bold", 600, "600"]
  const { result } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const lines = ${JSON.stringify(said)}.map((weight, at) => insert({ parent: shot, kind: "text", text: "Hi", weight, box: { x: 100, y: 100 + at * 120, w: 900, h: 100 } }))
    animate({ target: lines[0], at: 1, to: { weight: "Extra Bold" } })
    ;({ lines, held: lines.map((line) => get({ target: line })) })`)
  expect(result.held.map((each: unknown) => /SemiBold|Semi Bold/.test(JSON.stringify(each)))).toEqual(
    said.map(() => true),
  )
  expect(movesOf(fold(), result.lines[0])).toMatchObject([{ to: { weight: 800 } }])
})

it("reads show: false as hide and hide: false as show", async () => {
  const { fold, landed } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const [one, other] = [100, 400].map((y) => insert({ parent: shot, kind: "text", text: "Hi", box: { x: 100, y, w: 900, h: 200 } }))
    animate({ target: one, show: false, at: 5.2 })
    animate({ target: other, hide: false, at: 2 })
    ;[one, other]`)
  expect(result.map((id: string) => movesOf(fold(), id))).toMatchObject([
    [{ at: 5.2, to: { opacity: 0 } }],
    [{ at: 2, from: { opacity: 0 } }],
  ])
})

it("tells of two moves at once by what the script leaves, not by moves that follow or are gone", async () => {
  const { landed } = await openFilm()
  const { result, note } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const [one, other] = [100, 400].map((y) => insert({ parent: shot, kind: "text", text: "Hi", box: { x: 100, y, w: 900, h: 200 } }))
    animate({ target: one, at: 0.1, for: 0.2, to: { x: 10 } })
    animate({ target: one, at: 0.3, for: 0.5, to: { x: 40 } })
    const first = animate({ target: other, at: 1, from: { y: 40 } })
    animate({ target: other, at: 1.5, from: { y: 40 } })
    remove({ target: first })
    ;[one, other]`)
  expect(result).toHaveLength(2)
  expect(note).not.toContain("already changes")
})

it("opens a window over a chart without stretching the chart, and says so", async () => {
  const { landed } = await openFilm()
  const { result, note } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const win = insert({ parent: shot, kind: "frame", clip: true, box: ${box(100, 100, 800, 400)} })
    insert({ parent: win, kind: "path", d: "M0 0L10 5L20 0L30 9", stroke: "accent1", strokeWidth: 6, box: ${box(0, 50, 1600, 300)} })
    update({ target: win, box: { w: 1600 } })
    get({ target: win }).nodes.map(({ box }) => box)`)
  expect(result).toMatchObject([
    { w: 1600, h: 400 },
    { w: 1600, h: 300 },
  ])
  expect(note).toContain("kept their size")
})
