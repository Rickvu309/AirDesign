import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { coral, teal } from "./testing/brand-art.js"
import { openFilm } from "./testing/open-film.js"

const film = `const shot = insert({ kind: "shot", name: "Ask", beats: 8, ground: "${coral}" })
  const card = insert({ parent: shot, kind: "frame", name: "Card", fill: "${teal}", box: { x: 400, y: 300, w: 800, h: 400 } })
  const line = insert({ parent: card, kind: "text", name: "Line", text: "Find any number", size: 40, box: { x: 40, y: 40, w: 600, h: 60 } })
  const hand = insert({ parent: shot, kind: "shape", shape: "rect", name: "Hand", box: { x: 1500, y: 900, w: 40, h: 40 } })
  ;({ shot, card, line, hand })`

const node = (view: doom.Doom, id: string) => view.nodes.get(id as doom.NodeId)
const boxOf = (view: doom.Doom, id: string) => doom.propOf(node(view, id), "box")!
const textOf = (view: doom.Doom, id: string) => doom.propOf(node(view, id), "text")!
const tallOf = (view: doom.Doom, id: string) => doom.propOf(node(view, id), "motion")?.shapes?.tall
const upright = (view: doom.Doom) => doom.inShape(view, "tall")
const drawnOf = (view: doom.Doom, id: string) =>
  doom.propOf(node(view, id), "geometry") as { start: doom.Point; end: doom.Point }

async function opened() {
  const held = await openFilm()
  const { result } = await held.landed(film)
  const { shot, card, line, hand } = result as Record<"shot" | "card" | "line" | "hand", string>
  const tall = (script: string) => held.landed(`format({ to: "9:16" }); ${script}`)
  return { ...held, tall, shot, card, line, hand }
}

it("places a drawn line as a box in the same spot, and lets a format move and scale it", async () => {
  const { landed, tall, fold, shot } = await opened()
  const { result } =
    await landed(`const rule = insert({ parent: "${shot}", kind: "line", from: { x: 400, y: 500 }, to: { x: 1000, y: 500 } })
    const box = insert({ parent: "${shot}", kind: "shape", shape: "rect", box: { x: 400, y: 500, w: 600, h: 40 } })
    ;({ rule, box })`)
  const { rule, box } = result as Record<"rule" | "box", string>
  const { x, y, w } = boxOf(upright(fold()), box)
  expect(drawnOf(upright(fold()), rule)).toMatchObject({ start: { x, y }, end: { x: x + w, y } })
  await tall(`update({ target: "${rule}", from: { x: 90, y: 700 }, to: { x: 990, y: 700 } })`)
  expect(drawnOf(upright(fold()), rule)).toMatchObject({ start: { x: 90, y: 700 }, end: { x: 990, y: 700 } })
  await tall(`update({ target: "${rule}", scale: 0.5 })`)
  expect(drawnOf(upright(fold()), rule)).toMatchObject({ start: { x: 90, y: 700 }, end: { x: 540, y: 700 } })
  expect(drawnOf(fold(), rule)).toMatchObject({ start: { x: 400, y: 500 }, end: { x: 1000, y: 500 } })
  await landed(`update({ target: "${rule}", scale: 2 })`)
  expect(drawnOf(fold(), rule)).toMatchObject({ start: { x: 400, y: 500 }, end: { x: 1600, y: 500 } })
})

it("keeps a layer where a format put it when the film groups, moves or frees it later", async () => {
  const { landed, tall, fold, card, hand } = await opened()
  await tall(`update({ target: "${hand}", box: { x: 900, y: 1700 } }); update({ target: "${card}", scale: 1.5 })`)
  const { result: group } = await landed(`group({ targets: ["${hand}", "${card}"] })`)
  const [all, own] = [boxOf(upright(fold()), group as string), boxOf(upright(fold()), hand)]
  expect(all.x + own.x).toBeCloseTo(900, 0)
  expect(all.y + own.y).toBeCloseTo(1700, 0)
  await tall(`update({ target: "${group as string}", box: { x: 40, y: 200 } })`)
  const before = upright(fold())
  await landed(`ungroup({ target: "${group as string}" })`)
  expect(boxOf(upright(fold()), hand).y).toBeCloseTo(200 + boxOf(before, hand).y, 0)
  expect(boxOf(upright(fold()), card).w).toBeCloseTo(boxOf(before, card).w, 0)
  const [was, held] = [boxOf(upright(fold()), hand), boxOf(upright(fold()), card)]
  await landed(`move({ target: "${hand}", parent: "${card}" })`)
  expect(boxOf(upright(fold()), hand).y).toBeCloseTo(was.y - held.y, 0)
})

it("keeps both formats when the film groups layers later", async () => {
  const { landed, tall, fold, card, hand } = await opened()
  await tall(`update({ target: "${hand}", box: { x: 900, y: 1700 } })`)
  await landed(`format({ to: "1:1" }); update({ target: "${hand}", box: { x: 900, y: 900 } })`)
  const { result: group } = await landed(`group({ targets: ["${hand}", "${card}"] })`)
  for (const [shape, y] of [
    ["tall", 1700],
    ["square", 900],
  ] as const) {
    const view = doom.inShape(fold(), shape)
    expect(boxOf(view, group as string).y + boxOf(view, hand).y, shape).toBeCloseTo(y, 0)
  }
})

it("keeps the look of each paragraph when a line before it breaks", async () => {
  const { landed, tall, fold, line } = await opened()
  await landed(`update({ target: "${line}", text: "Big heading here\\n- one\\n- two" })`)
  const paras = textOf(fold(), line).paras
  await tall(`update({ target: "${line}", text: "Big heading\\nhere\\n- one\\n- two" })`)
  expect(textOf(upright(fold()), line).paras).toEqual([paras[0], paras[0], paras[1], paras[2]])
})

it("takes the scale of a layer from all that changed, not from one child", async () => {
  const { tall, fold, landed, card, line } = await opened()
  await tall(`update({ target: "${line}", size: 90 })`)
  expect(tallOf(fold(), card)).toBeUndefined()
  expect(textOf(upright(fold()), line).spans[0]?.size).toBe(90)
  await tall(`update({ target: "${card}", scale: 1.7 })`)
  expect(tallOf(fold(), card)).toEqual({ scale: 0.95625 })
  await landed(`update({ target: "${card}", box: { w: 400 } })`)
  expect(boxOf(upright(fold()), card).w).toBeCloseTo(400 * 0.95625, 1)
})

it("scales a frame with a thin border by any number", async () => {
  const { landed, tall, fold, card } = await opened()
  await landed(`update({ target: "${card}", stroke: "${coral}", strokeWidth: 1 })`)
  for (const by of [1.3, 1.6, 0.7, 1.7, 2.2]) await tall(`update({ target: "${card}", scale: ${String(by)} })`)
  expect(tallOf(fold(), card)?.scale).toBeCloseTo(0.5625 * 1.3 * 1.6 * 0.7 * 1.7 * 2.2, 2)
})

it("takes a border of its own width in a format", async () => {
  const { landed, tall, fold, card, line } = await opened()
  await landed(`update({ target: "${card}", stroke: "${coral}", strokeWidth: 7 })`)
  await tall(`update({ target: "${card}", strokeWidth: 8 })`)
  expect(doom.propOf(node(upright(fold()), card), "stroke")?.weight).toBeCloseTo(8, 1)
  expect(boxOf(upright(fold()), card)).toMatchObject({ w: 450, h: 225 })
  expect(textOf(upright(fold()), line).spans[0]?.size).toBeCloseTo(22.5, 1)
})

it("breaks lines anywhere, and never stores a word of them", async () => {
  const { landed, tall, fold, line } = await opened()
  for (const [words, broken] of [
    ["This is it", "This is\\nit"],
    ["a cargo go went", "a cargo go\\nwent"],
    ["go go go go", "go go go\\ngo"],
    ["東京都庁の展望台", "東京都庁の\\n展望台"],
    ["One two", "One \\ntwo"],
    ["One\\ntwo three", "One two three"],
    ["One\\ntwo three four", "One\\ntwo\\n\\nthree four"],
    ["Hello-world and more", "Hello-\\nworld and more"],
    ["this - or that", "this -\\nor that"],
    ["Find **any number** you like", "Find **any\\nnumber** you like"],
  ]) {
    await landed(`update({ target: "${line}", text: ${JSON.stringify(words).replaceAll("\\\\n", "\\n")} })`)
    await tall(`update({ target: "${line}", text: ${JSON.stringify(broken).replaceAll("\\\\n", "\\n")} })`)
    const wanted = broken!.replaceAll("\\n", "\n").replaceAll("*", "").replace(" \n", "\n")
    expect(textOf(upright(fold()), line).chars, words).toBe(wanted)
    expect(JSON.stringify(tallOf(fold(), line)), words).not.toMatch(/[a-z]+ [a-z]+|京/i)
  }
})

it("carries a format's line breaks over to new words", async () => {
  const { landed, tall, fold, line } = await opened()
  await tall(`update({ target: "${line}", text: "Find any\\nnumber" })`)
  await landed(`update({ target: "${line}", text: "Find every number" })`)
  expect(textOf(upright(fold()), line).chars).toBe("Find every\nnumber")
  await landed(`update({ target: "${line}", text: "Every price now" })`)
  expect(textOf(upright(fold()), line).chars).toBe("Every\nprice now")
  await landed(`update({ target: "${line}", text: "Every **price**\\nin one place" })`)
  const text = textOf(upright(fold()), line)
  expect(text.chars.split("\n")).toHaveLength(2)
  expect(text.spans.at(-1)?.end).toBe(text.chars.length)
})

it("says so when the film loses a layer that a format's camera looks at", async () => {
  const { landed, tall, shot, hand } = await opened()
  await tall(`camera({ shot: "${shot}", moves: [{ at: 0, see: "${hand}", fill: 0.5 }] })`)
  const { note } = await landed(`remove({ target: "${hand}" })`)
  expect(String(note)).toContain("The camera in 9:16 looked at a layer that is gone now")
})

it("hides an arrow in one format, and what waits for it keeps its beat", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const [card, hand] = [100, 900].map((x) => insert({ parent: shot, kind: "shape", shape: "rect", box: { x, y: 300, w: 200, h: 200 } }))
    const press = animate({ target: hand, at: 2, for: 0.5, to: { on: card } })
    animate({ target: card, after: press, to: { x: 80 } })
    ;({ shot, card, hand })`)
  const { problems = [] } = await landed(`format({ to: "9:16" })
    update({ target: "${result.hand}", hidden: true })
    screenshot({ target: "${result.shot}" })`)
  expect(problems.map(({ code }: { code: string }) => code)).not.toContain("move-lost")
  const tall = doom.inShape(fold(), "tall")
  expect(doom.propOf(tall.nodes.get(result.hand), "hidden")).toBe(true)
})

const waiting = `const shot = insert({ kind: "shot", beats: 12 })
  const boxed = (parent, x) => insert({ parent, kind: "shape", shape: "rect", box: { x, y: 300, w: 200, h: 200 } })
  const list = insert({ parent: shot, kind: "frame", box: { x: 0, y: 0, w: 900, h: 600 } })
  for (const x of [0, 220, 440, 660]) boxed(list, x)
  const [b, c] = [1000, 1300].map((x) => boxed(shot, x))
  const rows = animate({ target: list, at: 1, for: 1, by: "child", every: 1, from: { opacity: 0 } })
  const second = animate({ target: b, after: rows, to: { x: 80 } })
  animate({ target: c, after: second, to: { x: 80 } })
  ;({ shot, list, b, c, rows })`

it("keeps the beat of a camera in one format when the layer it waited for is removed", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(waiting)
  await landed(`format({ to: "9:16" })
    camera({ shot: "${result.shot}", moves: [{ at: 0, see: "${result.shot}" }, { after: "${result.list}", see: "${result.b}" }] })`)
  await landed(`remove({ target: "${result.list}" })`)
  const timing = doom.propOf(fold().nodes.get(result.shot), "timing")
  expect(timing?.shapes?.tall?.camera?.[1]).toMatchObject({ at: 5, see: result.b })
})

it("counts the parts of a hidden list that came one after another", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(waiting)
  await landed(`format({ to: "9:16" }); update({ target: "${result.list}", hidden: true })`)
  const list = doom.inShape(fold(), "tall").nodes.get(result.list)!
  expect(doom.beatsAlone(fold(), list)).toEqual({ moves: [{ id: 1, at: 1, for: 4 }] })
})

it("tells when a hidden layer lost what it waited for, since others wait for it", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(waiting)
  const { result: read } = await landed(`update({ target: "${result.b}", hidden: true })
    remove({ target: ${JSON.stringify(result.rows)} })
    get({ target: "${result.shot}" })`)
  expect(JSON.stringify(read.problems)).toContain("which is hidden, waits for a move that is gone")
})

it("sends a move to a place in one format, and keeps the rest of its pose", async () => {
  const { landed, fold, hand } = await opened()
  await landed(`animate({ target: "${hand}", at: 1, to: { x: 100, y: 50, scale: 2, rotate: 30, reveal: 1 } })
    animate({ target: "${hand}", at: 4, steps: [{ at: 0, x: 1, scale: 2 }, { at: 1, x: 9, scale: 1 }] })`)
  await landed(`format({ to: "9:16" })
    animate({ target: { layer: "${hand}", move: 1 }, to: { place: [540, 700] } })
    animate({ target: { layer: "${hand}", move: 2 }, steps: [{ place: [540, 700] }, { place: [540, 900] }] })`)
  const tall = tallOf(fold(), hand)
  expect(tall?.moves?.[0]?.to).toEqual({ x: expect.any(Number), y: expect.any(Number) })
  expect(tall?.moves?.[1]?.steps).toHaveLength(2)
  expect(JSON.stringify(tall?.moves)).not.toContain("scale")
})

it("keeps bold words that hold an empty line free of stars, in a new text and a changed one", async () => {
  const { landed, fold, line, shot } = await opened()
  const text = "**One\\n\\nTwo** and **three\\n**four"
  const { result } = await landed(`update({ target: "${line}", text: "${text}" })
    insert({ parent: "${shot}", kind: "text", text: "${text}", size: 40, box: { x: 0, y: 0, w: 900, h: 300 } })`)
  for (const id of [line, String(result)]) expect(textOf(fold(), id).chars).toBe("One\n\nTwo and three\nfour")
})
