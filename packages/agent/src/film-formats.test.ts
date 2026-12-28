import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { guides } from "@airdesign/taste"
import type { DeckHost, FilmShown } from "./deck-host.js"
import { coral, teal } from "./testing/brand-art.js"
import { openFilm, photo } from "./testing/open-film.js"

const film = `const shot = insert({ kind: "shot", name: "Ask", beats: 8, ground: "${coral}" })
  const card = insert({ parent: shot, kind: "frame", name: "Card", radius: 20, fill: "${teal}", box: { x: 400, y: 300, w: 800, h: 400 } })
  const line = insert({ parent: card, kind: "text", name: "Line", text: "Find any number", size: 40, box: { x: 40, y: 40, w: 600, h: 60 } })
  const hand = insert({ parent: shot, kind: "shape", shape: "rect", name: "Hand", box: { x: 1500, y: 900, w: 40, h: 40 } })
  animate({ target: hand, at: 1, to: { x: -320, y: -160 } })
  animate({ target: hand, at: 3, to: { x: -640, y: -320 } })
  camera({ shot, moves: [{ at: 0, x: 960, y: 540, w: 1920 }, { at: 4, x: 800, y: 500, w: 960 }] })
  ;({ shot, card, line, hand })`

const node = (view: doom.Doom, id: string) => view.nodes.get(id as doom.NodeId)
const boxOf = (view: doom.Doom, id: string) => doom.propOf(node(view, id), "box")
const textOf = (view: doom.Doom, id: string) => doom.propOf(node(view, id), "text")
const movesOf = (view: doom.Doom, id: string) => doom.propOf(node(view, id), "motion")?.moves
const cameraOf = (view: doom.Doom, id: string) => doom.propOf(node(view, id), "timing")?.camera

async function opened(host: Partial<DeckHost> = {}) {
  const held = await openFilm(host)
  const { result } = await held.landed(film)
  const { shot, card, line, hand } = result as Record<"shot" | "card" | "line" | "hand", string>
  const refusal = async (script: string) => String((await held.run(script)).note)
  return { ...held, refusal, shot, card, line, hand }
}

it("starts a format as the same film in the middle, at one size", async () => {
  const { fold, shot, card, line, hand } = await opened()
  const tall = doom.inShape(fold(), "tall")
  const by = 1080 / 1920
  expect(doom.deckOf(tall).size).toMatchObject({ w: 1080, h: 1920 })
  expect(boxOf(tall, card)).toMatchObject({ x: 400 * by, y: 960 - 240 * by, w: 800 * by, h: 400 * by })
  expect(boxOf(tall, line)).toMatchObject({ x: 40 * by, y: 40 * by })
  expect(textOf(tall, line)?.spans[0]?.size).toBe(40 * by)
  expect(movesOf(tall, hand)?.map(({ to }) => to)).toEqual([
    { x: -320 * by, y: -160 * by },
    { x: -640 * by, y: -320 * by },
  ])
  expect(cameraOf(tall, shot)?.map(({ x, y, w }) => [x, y, w])).toEqual([
    [540, 960, 1080],
    [450, 937.5, 540],
  ])
  expect(tall.bands?.get(shot as doom.NodeId)).toEqual({ x: 0, y: (1 - by * by) / 2, w: 1, h: by * by })
  expect(doom.inShape(fold(), "wide")).toBe(fold())
})

it("lays a format out again, and keeps only what differs", async () => {
  const { landed, fold, shot, card, line, hand } = await opened()
  const before = fold()
  await landed(`format({ to: "9:16" })
    update({ target: "${card}", scale: 2 })
    update({ target: "${card}", box: { x: 90, y: 700 } })
    update({ target: "${line}", text: "Find any\\nnumber", align: "center" })
    animate({ target: { layer: "${hand}", move: 2 }, to: { x: 80 } })
    camera({ shot: "${shot}", moves: [{ at: 0, see: "${card}", fill: 0.9 }] })`)
  const [now, tall] = [fold(), doom.inShape(fold(), "tall")]
  for (const id of [card, line, hand]) expect(boxOf(now, id)).toEqual(boxOf(before, id))
  expect(textOf(now, line)).toEqual(textOf(before, line))
  expect(cameraOf(now, shot)).toEqual(cameraOf(before, shot))
  expect(doom.propOf(node(now, card), "motion")?.shapes).toEqual({ tall: { scale: 1.125, box: { x: 90, y: 700 } } })
  expect(doom.propOf(node(now, line), "motion")?.shapes).toEqual({
    tall: { breaks: { of: 13, at: [7] }, align: "center" },
  })
  expect(doom.propOf(node(now, hand), "motion")?.shapes).toEqual({ tall: { moves: [{ id: 2, to: { x: 80 } }] } })
  expect(boxOf(tall, card)).toMatchObject({ x: 90, y: 700, w: 900, h: 450 })
  expect(textOf(tall, line)).toMatchObject({ chars: "Find any\nnumber", spans: [{ size: 45 }] })
  expect(cameraOf(tall, shot)).toEqual([{ at: 0, see: card, fill: 0.9 }])
  expect(doom.shapesIn(now)).toEqual(["tall"])
})

it("carries new words and beats into a format, and says what stays there", async () => {
  const { landed, fold, shot, line, hand } = await opened()
  await landed(`format({ to: "9:16" })
    update({ target: "${line}", text: "Find any\\nnumber" })
    animate({ target: { layer: "${hand}", move: 2 }, to: { x: 80 } })
    camera({ shot: "${shot}", moves: [{ at: 0, x: 540, y: 960, w: 1080 }, { at: 4, x: 540, y: 700, w: 800 }] })`)
  const { note, result } = await landed(`update({ target: "${line}", text: "Find any price" })
    shift({ shot: "${shot}", from: 2, by: 1 })
    insert({ parent: "${shot}", kind: "shape", shape: "rect", box: { x: 0, y: 0, w: 40, h: 40 } })
    ;({ film: get().formats, line: get({ target: "${line}" }), shot: get({ target: "${shot}" }) })`)
  const tall = doom.inShape(fold(), "tall")
  expect(textOf(tall, line)?.chars).toBe("Find any\nprice")
  expect(movesOf(tall, hand)?.map(({ at, to }) => [at, to?.x])).toEqual([
    [1, -180],
    [4, 80],
  ])
  expect(cameraOf(tall, shot)?.map(({ at }) => at)).toEqual([0, 5])
  expect(String(note)).toContain("also in 9:16")
  expect(String(note)).toContain('"Line"')
  expect(String(note)).toContain("Layers new in this call have no place of their own there yet: 1")
  expect(result).toMatchObject({ film: ["9:16"], line: { formats: { "9:16": { breaks: { of: 13, at: [7] } } } } })
  expect(result.shot).toMatchObject({ formats: ["9:16"] })
  expect(JSON.stringify(result.shot)).not.toContain("shapes")
})

it("forgets a format's word on a move that is taken out", async () => {
  const { landed, fold, hand } = await opened()
  await landed(`format({ to: "1:1" }); animate({ target: { layer: "${hand}", move: 2 }, to: { x: 80 } })`)
  expect(doom.shapesIn(fold())).toEqual(["square"])
  await landed(`remove({ target: { layer: "${hand}", move: 2 } })`)
  expect(doom.propOf(node(fold(), hand), "motion")?.shapes).toBeUndefined()
})

it("refuses in a format what every format shares, and lands nothing of that call", async () => {
  const { refusal, fold, shot, card, line, hand } = await opened()
  const before = fold()
  const refused = [
    [`update({ target: "${line}", text: "Find all" })`, "The words are the same in every format"],
    [`update({ target: "${card}", fill: "${coral}" })`, "Colors, pictures and looks are the same"],
    [`animate({ target: "${hand}", at: 5, to: { y: 1 } })`, "Every format has the same moves"],
    [`animate({ target: { layer: "${hand}", move: 1 }, at: 2 })`, "Every format has the same moves"],
    [`update({ target: "${shot}", beats: 9 })`, "The beats, the sound and the joins are the same"],
    [`remove({ target: "${hand}" })`, "A format takes no remove"],
    [`format({ to: "1:1" })`, "One call works in one format"],
  ] as const
  for (const [script, why] of refused)
    expect(
      await refusal(`format({ to: "9:16" }); update({ target: "${card}", hidden: true }); ${script}`),
      script,
    ).toContain(why)
  expect(await refusal(`update({ target: "${card}", hidden: true }); format({ to: "9:16" })`)).toContain(
    "Put format before every change",
  )
  expect(await refusal(`format({ to: "16:9" })`)).toContain("The film is 16:9 already")
  expect(await refusal(`format({ to: "4:5" })`)).toContain("16:9, 9:16")
  expect(fold()).toBe(before)
})

it("shows every format in one call, and says which one a problem is in", async () => {
  const sizes: number[][] = []
  const filmed: NonNullable<DeckHost["filmed"]> = async (_deck, fold, shots): Promise<FilmShown> => {
    const { w, h } = doom.deckOf(fold).size
    sizes.push([w, h])
    const quiet = { faults: [], jumps: [], idle: [], short: [], tallest: 0.2, speaks: true, plays: [], sounds: [] }
    const nearer = w > h ? 3 : 1.2
    const framed = h > w ? shots.map((id) => ({ layer: id, why: "tiny" as const, beat: 0, high: 0.01 })) : []
    return {
      sheets: [{ data: `${String(w)} by ${String(h)}`, shots }],
      notes: [],
      film: {
        shots: shots.map((id) => ({ id, ...quiet, framed, used: h > w ? 0.6 : 1, smallest: 0.03, nearer })),
        calm: { still: 0.6, small: 0.1, big: 0.3 },
        rests: [],
        ending: 2,
      },
    }
  }
  const { landed, pictures, shot, card } = await opened({ filmed, screenshots: async () => new Map() })
  const alone = await landed(`screenshot({ target: "${shot}", formats: true })`)
  expect(String(alone.note)).toContain("one format so far")
  await landed(`format({ to: "9:16" }); update({ target: "${card}", hidden: true })`)
  await landed(`format({ to: "1:1" }); update({ target: "${card}", hidden: true })`)
  sizes.length = pictures.length = 0
  const { problems, note } = await landed(`screenshot({ formats: true })`)
  expect(sizes).toEqual([
    [1920, 1080],
    [1080, 1920],
    [1080, 1080],
  ])
  expect(pictures).toEqual(["1920 by 1080", "1080 by 1920", "1080 by 1080"])
  expect(String(note)).toContain("After the pictures in 16:9 come 1 in 9:16, then 1 in 1:1.")
  expect(problems.map(({ code, note: said }: { code: string; note: string }) => [code, said.slice(0, 8)])).toEqual([
    ["words-tiny", "In 9:16:"],
    ["shot-small", "In 9:16:"],
    ["shot-flat", "In 9:16:"],
    ["shot-flat", "In 1:1: "],
  ])
})

it("scales a frame with four corners of its own, twice", async () => {
  const { landed, fold, card } = await opened()
  await landed(`update({ target: "${card}", radius: [9.3, 9.3, 9.3, 2.7] })`)
  await landed(`format({ to: "9:16" }); update({ target: "${card}", scale: 1.37 })`)
  await landed(`format({ to: "9:16" }); update({ target: "${card}", scale: 1.7 })`)
  expect(doom.propOf(node(fold(), card), "motion")?.shapes?.tall?.scale).toBeCloseTo(0.5625 * 1.37 * 1.7, 2)
})

it("says when a shot was not laid out for the format it is shown in", async () => {
  const filmed: NonNullable<DeckHost["filmed"]> = async (_deck, _fold, shots) => ({
    sheets: [{ data: "picture", shots }],
    notes: [],
    film: {
      shots: shots.map((id) => ({
        id,
        ...{
          faults: [],
          jumps: [],
          idle: [],
          short: [],
          framed: [],
          used: 1,
          smallest: 0.05,
          nearer: 1,
          tallest: 0.2,
          speaks: true,
          plays: [],
          sounds: [],
        },
      })),
      calm: { still: 0.6, small: 0.1, big: 0.3 },
      rests: [],
      ending: 2,
    },
  })
  const { landed, shot, card } = await opened({ filmed, screenshots: async () => new Map() })
  const codes = async (script: string) =>
    (await landed(script)).problems.map(({ code }: { code: string }) => code) as readonly string[]
  expect(await codes(`format({ to: "9:16" }); screenshot({ target: "${shot}" })`)).toContain("shot-same")
  const laid = `format({ to: "9:16" }); update({ target: "${card}", scale: 2 }); screenshot({ target: "${shot}" })`
  expect(await codes(laid)).not.toContain("shot-same")
})

it("runs the script its guide shows", async () => {
  const markdown = guides("motion").find(({ name }) => name === "film-formats")!.markdown
  const script = /^```js\n([\s\S]*?)^```/m.exec(markdown)![1]!
  const { landed, fold } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", name: "Chat", beats: 8 })
    const title = insert({ parent: shot, kind: "text", text: "The answer was in the chat", size: 90, box: { x: 80, y: 60, w: 1700, h: 110 } })
    const sidebar = insert({ parent: shot, kind: "shape", shape: "rect", box: { x: 0, y: 200, w: 300, h: 880 } })
    const chat = insert({ parent: shot, kind: "frame", box: { x: 400, y: 300, w: 1000, h: 700 } })
    animate({ target: chat, from: { y: 300 } })
    ;({ shot, title, sidebar, chat })`)
  const { shot, title, sidebar, chat } = result as Record<string, string>
  const names = Object.entries({ shot, title, sidebar, chat }).map(([name, id]) => `const ${name} = "${String(id)}"\n`)
  const { problems } = await landed(`${names.join("")}${script}`)
  expect(problems).toEqual([])
  const tall = doom.inShape(fold(), "tall")
  expect(textOf(tall, title!)?.chars).toBe("The answer\nwas in\nthe chat")
  expect(doom.propOf(node(tall, sidebar!), "hidden")).toBe(true)
  expect(boxOf(tall, chat!)).toMatchObject({ x: 60, y: 980 })
  expect(movesOf(tall, chat!)?.[0]?.from).toEqual({ y: 600 })
})

it("keeps a bold line that breaks, and lets one format fade what the others show", async () => {
  const { landed, fold, line, hand } = await opened()
  await landed(`update({ target: "${line}", text: "**Find any number**" })
    animate({ target: "${hand}", at: 5, to: { opacity: 1 } })`)
  await landed(`format({ to: "9:16" })
    update({ target: "${line}", text: "**Find any\\nnumber**" })
    animate({ target: { layer: "${hand}", move: 3 }, to: { opacity: 0 } })`)
  const tall = doom.inShape(fold(), "tall")
  expect(textOf(tall, line)?.chars).toBe("Find any\nnumber")
  expect(movesOf(tall, hand)?.[2]?.to).toEqual({ opacity: 0 })
  expect(movesOf(fold(), hand)?.[2]?.to).toEqual({ opacity: 1 })
})

it("changes a shot of photos in no format, and says that before it lands", async () => {
  const { landed, refusal, fold } = await opened()
  const { made } = (
    await landed(`${photo}
    ;({ made: insert({ kind: "shot", photo, beats: 4 }) })`)
  ).result as { readonly made: string }
  const before = fold()
  expect(await refusal(`format({ to: "9:16" }); update({ target: "${made}", beats: 9 })`)).toContain("shot of photos")
  expect(fold()).toBe(before)
})

it("lays a film that started upright out wide, and leaves the upright one as it is", async () => {
  const { landed, fold } = await openFilm()
  await landed("variables({ size: { w: 1080, h: 1920 } })")
  const { result } = await landed(film)
  const { card } = result as Record<"card", string>
  const before = boxOf(fold(), card)
  const by = 1080 / 1920
  expect(boxOf(doom.inShape(fold(), "wide"), card)).toMatchObject({ w: 800 * by, h: 400 * by })
  await landed(`format({ to: "16:9" }); update({ target: "${card}", box: { x: 100, y: 90 } })`)
  expect(doom.deckOf(doom.inShape(fold(), "wide")).size).toMatchObject({ w: 1920, h: 1080 })
  expect(boxOf(doom.inShape(fold(), "wide"), card)).toMatchObject({ x: 100, y: 90 })
  expect(boxOf(fold(), card)).toEqual(before)
  expect((await landed("get()")).result.formats).toEqual(["16:9"])
})
