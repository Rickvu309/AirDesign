import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import type { SlideShot } from "./deck-host.js"
import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Size = { readonly w: number; readonly h: number }

const start = (size?: Size) =>
  doom.doomFromTree({
    theme: testTheme,
    ...(size === undefined ? {} : { size }),
    slides: [{ name: "Title", children: [] }],
  }).doom
const estimate = doom.measureWith({})

type Painted = Parameters<NonNullable<DeckHost["screenshots"]>>
type Answer = Record<string, any>

async function opened(size?: Size, answer: (at: number) => SlideShot = (at) => `picture-${String(at)}`) {
  const painted: { slides: Painted[2]; width: Painted[3]; view: Painted[4] }[] = []
  const host: DeckHost = {
    ...memoryDecks(() => start(size)),
    measure: async () => ({ measure: estimate, missing: new Map() }),
    screenshots: async (_deck, _fold, slides, width, view) => {
      painted.push({ slides, width, view })
      return new Map(slides.map((slide) => [slide, answer(painted.length)]))
    },
    sheet: async () => "sheet",
  }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => "minted" }
  const execute = async (args: Answer) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool("airdesign_execute", args, session, host)
    return { ...result, fields: result.fields as Answer }
  }
  const { deck, slides } = (await execute({ script: "createDeck()" })).fields as { deck: string; slides: string[] }
  const drawn = await execute({
    deck,
    script: `insert({ kind: "shape", parent: "${slides[0]!}", shape: "ellipse", box: { x: 100, y: 100, w: 40, h: 40 } })`,
  })
  return {
    run: (script: string) => execute({ deck, script }),
    painted,
    slide: slides[0]!,
    eye: drawn.fields.result as string,
  }
}

it("asks for the target layer alone, at the width asked, and answers its picture", async () => {
  const { run, painted, slide, eye } = await opened()
  const answer = await run(`screenshot({ target: "${eye}", zoom: true, width: 640 })`)
  expect(painted).toEqual([{ slides: [slide], width: 640, view: { zoom: eye } }])
  expect(answer.screenshots).toEqual(["picture-1"])
  expect(answer.fields.screenshots).toEqual([slide])
})

it("shows several areas of one slide in one call, in the order asked, each once, beside the whole slide", async () => {
  const { run, painted, slide, eye } = await opened()
  const area = "{ x: 100, y: 50, w: 60, h: 40 }"
  const answer = await run(
    `screenshot({ target: "${eye}", zoom: true })
    screenshot({ target: "${slide}" })
    screenshot({ target: "${eye}", zoom: ${area}, grid: true })
    screenshot({ target: "${eye}", zoom: true })`,
  )
  expect(painted).toEqual([
    { slides: [slide], width: 1280, view: undefined },
    { slides: [slide], width: 1280, view: { zoom: eye } },
    { slides: [slide], width: 1280, view: { zoom: { x: 100, y: 50, w: 60, h: 40 }, grid: true } },
  ])
  expect(answer.screenshots).toEqual(["picture-2", "picture-1", "picture-3"])
  expect(answer.fields.screenshots).toEqual([slide, slide, slide])
})

it("lays a grid over the whole slide without zoom, and shows a slide whole when it is its own zoom target", async () => {
  const { run, painted, slide } = await opened()
  await run(`screenshot({ target: "${slide}", grid: true })`)
  await run(`screenshot({ target: "${slide}", zoom: true, grid: false })`)
  await run(`screenshot({ target: "${slide}", zoom: false })`)
  expect(painted.map(({ view }) => view)).toEqual([{ grid: true }, undefined, undefined])
})

it("counts each zoomed view against the 4 a call takes, and takes more with limit", async () => {
  const { run, slide } = await opened()
  const six = (limit: string) =>
    `for (let at = 0; at < 6; at += 1) screenshot({ target: "${slide}", zoom: { x: at * 100, y: 0, w: 50, h: 50 }${limit} })`
  const plain = await run(six(""))
  expect(plain.screenshots).toHaveLength(4)
  expect(plain.fields.note).toContain(
    "Screenshots of the first 4 views asked for only. Ask for the rest in another call.",
  )
  expect((await run(six(", limit: 6"))).screenshots).toHaveLength(6)
})

const areas = (slide: string) =>
  `for (let at = 0; at < 10; at += 1) screenshot({ target: "${slide}", zoom: { x: at * 100, y: 0, w: 50, h: 50 }, limit: 10 })`

it("stops asking for views of a slide the server refused, and says why once", async () => {
  const { run, painted, slide } = await opened(undefined, () => ({ failure: "refused", note: "Too heavy." }))
  const answer = await run(areas(slide))
  expect(painted).toHaveLength(1)
  expect(String(answer.fields.note).split("Too heavy.")).toHaveLength(2)
  await run(`screenshot({ target: "${slide}" }); ${areas(slide)}`)
  expect(painted).toHaveLength(2)
})

it("still paints the other slides after one is refused", async () => {
  const { run, painted, slide } = await opened(undefined, (at) =>
    at === 1 ? { failure: "refused", note: "Too heavy." } : "picture",
  )
  const answer = await run(
    `const next = insert({ kind: "slide" })
    screenshot({ target: "${slide}", grid: true })
    screenshot({ target: "${slide}", zoom: { x: 0, y: 0, w: 50, h: 50 } })
    screenshot({ target: next, grid: true })`,
  )
  expect(painted).toHaveLength(2)
  expect(answer.screenshots).toEqual(["picture"])
})

it("goes on to the next view when only one view was refused", async () => {
  const { run, painted, slide } = await opened(undefined, (at) =>
    at === 1 ? { failure: "refused", note: "Off the slide.", viewOnly: true } : "picture",
  )
  expect((await run(areas(slide))).screenshots).toHaveLength(9)
  expect(painted).toHaveLength(10)
})

it("keeps the contact sheet of the whole deck beside a zoomed view", async () => {
  const { run, slide, eye } = await opened()
  const answer = await run(`screenshot({ target: "${eye}", zoom: true }); screenshot()`)
  expect(answer.screenshots).toEqual(["picture-2", "sheet"])
  expect(answer.fields.sheets).toEqual([[slide]])
})

it("names the layer a later line of the script removed", async () => {
  const { run, painted, eye } = await opened()
  const answer = await run(`screenshot({ target: "${eye}", zoom: true }); remove({ target: "${eye}" })`)
  expect(painted).toEqual([])
  expect(answer.fields.note).toContain(`No screenshot of ${eye}: it is no longer on the deck.`)
})

it("follows a layer a later line of the script moved to another slide", async () => {
  const { run, painted, eye } = await opened()
  const answer = await run(
    `const next = insert({ kind: "slide" }); screenshot({ target: "${eye}", zoom: true }); move({ target: "${eye}", parent: next }); next`,
  )
  expect(painted.map(({ slides }) => slides)).toEqual([[answer.fields.result]])
})

it("enlarges a part of a small banner past the banner's own width, and keeps the whole banner at it", async () => {
  const { run, painted, slide, eye } = await opened({ w: 300, h: 250 })
  await run(`screenshot({ target: "${eye}", zoom: true })`)
  await run(`screenshot({ target: "${eye}", zoom: { x: 0, y: 0, w: 50, h: 50 }, width: 1920 })`)
  await run(`screenshot({ target: "${slide}", grid: true })`)
  expect(painted.map(({ width }) => width)).toEqual([1280, 1920, 300])
  expect((await run(`screenshot({ target: "${slide}", width: 1280 })`)).fields).toMatchObject({
    ok: false,
    field: "width",
  })
})

it.each([
  ["zoom: 2", "zoom"],
  ["zoom: { x: 0, y: 0, w: 100 }", "zoom"],
  ["zoom: { x: 0, y: 0, w: 100, h: 0.5 }", "zoom"],
  ["zoom: { x: 0, y: 0, w: 100, h: 100, scale: 2 }", "zoom"],
  ["zoom: { x: 1920, y: 0, w: 100, h: 100 }", "zoom"],
  ["zoom: { x: -200, y: 0, w: 100, h: 100 }", "zoom"],
  ["grid: 8", "grid"],
])("refuses %s, names the field and says what to give", async (fields, field) => {
  const { run, painted, slide } = await opened()
  const answer = await run(`screenshot({ target: "${slide}", ${fields} })`)
  expect(answer.fields).toMatchObject({ ok: false, refusal: "field", field })
  expect(answer.fields.note).toMatch(/Give true/)
  expect(painted).toEqual([])
})

it.each(["zoom: true", "grid: true"])("refuses %s without a target", async (fields) => {
  const { run } = await opened()
  const answer = await run(`screenshot({ ${fields} })`)
  expect(answer.fields).toMatchObject({ ok: false, refusal: "field", field: "target" })
})
