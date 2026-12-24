import type { ProductSize } from "@airdesign/doom"
import { formats, productFormats } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { agent } from "./testing/kit-copy.js"

type Said = { readonly code: string; readonly node: string; readonly note: string }
type Found = { readonly findings: readonly Said[]; readonly advisories?: readonly Said[] }

const pages = productFormats.page
const pageNamed = (name: string) => pages.find((each) => each.name === name)!.size
const wide = formats[0]!.size

async function drawn(size: ProductSize, script: string) {
  const { call, made } = agent(size)
  const { deck } = await made()
  const run = async (said: string) => {
    const { ok, fields } = await call("execute", { deck, script: said })
    expect(ok, JSON.stringify(fields)).toBe(true)
    return fields
  }
  const read = async () => (await run("findings({ limit: 40 })")).result as Found
  const edit = await run(`const s = get().slides[0]\n${script}`)
  return { run, call, deck, read, result: edit.result, problems: (edit.problems ?? []) as readonly Said[] }
}

const coded = (found: readonly Said[], code: string) => found.filter((each) => each.code === code)
const seen = ({ findings, advisories = [] }: Found) => [...findings, ...advisories]

const line = (px: number, h: number) =>
  `insert({ parent: s, kind: "text", text: "Doors open at nine", size: ${String(px)}, box: { x: 200, y: ${String(h / 2)}, w: 700, h: 100 } })`

async function smallText(size: ProductSize, px: number) {
  const { problems, read } = await drawn(size, line(px, size.h))
  const edit = coded(problems, "small-text").map(({ note }) => note)
  expect(coded((await read()).findings, "small-text").map(({ note }) => note)).toEqual(edit)
  return edit
}

describe("text on a page is held to its own format's floor", () => {
  it.each(pages.map(({ name, size, text }) => ({ name, size, smallest: text!.smallest })))(
    "names text under $smallest px on the $name page, and none at it",
    async ({ size, smallest }) => {
      const under = await smallText(size, smallest - 1)
      expect(under).toHaveLength(1)
      expect(under[0]).toContain(`its words are ${String(smallest - 1)} px, under the ${String(smallest)} px`)
      expect(under[0]).toContain(`set size: ${String(smallest)}`)
      expect(await smallText(size, smallest)).toEqual([])
    },
  )

  it("names 20 px text on the square page and not on A4", async () => {
    expect(await smallText(pageNamed("square"), 20)).toHaveLength(1)
    expect(await smallText(pageNamed("a4"), 20)).toEqual([])
  })
})

it.each([
  { file: "page", size: pageNamed("square"), unit: "page" },
  { file: "deck", size: wide, unit: "slide" },
])(
  "says what it checked in a $file in that file's own words",
  async ({ size, unit }) => {
    const { run, call, deck } = await drawn(size, "")
    const read = async (script: string) => (await run(script)).result as { readonly checked: string }
    expect((await read("findings()")).checked).toContain(`1 ${unit}, `)
    await run('insert({ kind: "slide" })')
    expect((await read("findings()")).checked).toContain(`2 ${unit}s, `)
    expect((await read('findings({ kind: "block", block: "agenda" })')).checked).toContain(
      `${String(size.w)}×${String(size.h)} ${unit} in this ${unit === "page" ? "page" : "deck"}'s style`,
    )
    const past = `findings({ kind: "block", block: "agenda", box: { x: 0, y: 0, w: 9000, h: 600 } })`
    expect(JSON.stringify((await run(past)).result)).toContain(`runs past the ${unit}'s edge`)
    const stray = await call("execute", { deck, script: 'findings({ block: "agenda" })' })
    expect(stray.fields.note).toContain(`For layers on the ${unit === "page" ? "file" : "deck"}, send target`)
  },
  60_000,
)

const slideOnly = ["empty-band", "body-gap", "source-moves", "squeezed-chart", "title-number"]

function sketch({ w, h }: ProductSize) {
  const box = (x: number, y: number, wide: number, high: number) =>
    `{ x: ${String(Math.round(x * w))}, y: ${String(Math.round(y * h))}, w: ${String(Math.round(wide * w))}, h: ${String(Math.round(high * h))} }`
  const fill = (y: number, high: number) =>
    `insert({ parent: s, kind: "shape", fill: "accent1", box: ${box(0.0625, y, 0.875, high)} })`
  const bars = [0, 1, 2]
    .map((at) => {
      const tall = 0.05 + at * 0.01
      const x = 0.1 + at * 0.28
      return `insert({ parent: s, kind: "shape", fill: "accent1", box: ${box(x + 0.02, 0.65 - tall, 0.08, tall)} })
insert({ parent: s, kind: "text", text: "Excluding retail and wholesale jobs in every region", size: 40, box: ${box(x, 0.66, 0.12, 0.3)} })`
    })
    .join("\n")
  const title = (words: string) =>
    `insert({ parent: s, kind: "text", textStyle: "title", text: "${words}", box: ${box(0.0625, 0.074, 0.875, 0.065)} })`
  const source = (y: number) =>
    `insert({ parent: s, kind: "text", textStyle: "caption", text: "Source: company filings", box: ${box(0.0625, y, 0.875, 0.03)} })`
  const chart = `insert({ kind: "block", block: "column", parent: s, title: "", box: ${box(0.0625, 0.26, 0.875, 0.62)} })`
  const several = (...bodies: readonly string[]) =>
    bodies.map((body, at) => (at === 0 ? body : `{ const s = insert({ kind: "slide" })\n${body} }`)).join("\n")
  return { fill, bars, title, source, chart, several }
}

function untitled(size: ProductSize) {
  const { fill, bars, several } = sketch(size)
  return { one: bars, several: several(bars, fill(0.3, 0.1), fill(0.5, 0.1), bars) }
}

function titled(size: ProductSize) {
  const { fill, bars, title, source, chart, several } = sketch(size)
  const full = `${title("Costs fell")}\n${fill(0.24, 0.6)}\n${source(0.917)}`
  return several(
    full,
    full,
    full,
    `${title("Costs fell")}\n${fill(0.34, 0.5)}\n${source(0.85)}`,
    `${title("Revenue grew")}\n${fill(0.26, 0.18)}`,
    `${title("Jobs by definition")}\n${bars}`,
    `${title("Cloud spend rose 38% in 2025")}\n${chart}\n${source(0.917)}`,
  )
}

const shapeCodes = (found: Found) =>
  [...new Set(seen(found).map(({ code }) => code))].filter((code) => slideOnly.includes(code)).toSorted()

describe("a page is not judged as a slide", () => {
  const poster = pageNamed("poster")

  it.each([
    { name: "a poster with no title band or source line", script: untitled(poster).one },
    { name: "several such pages", script: untitled(poster).several },
    { name: "pages that do carry titles and sources", script: titled(poster) },
  ])("gives no slide advice on $name", async ({ script }) => {
    const { problems, read } = await drawn(poster, script)
    expect(problems.filter(({ code }) => slideOnly.includes(code))).toEqual([])
    expect(shapeCodes(await read())).toEqual([])
  })

  it("still gives a deck every one of them for the same content", async () => {
    const { read } = await drawn(wide, titled(wide))
    expect(shapeCodes(await read())).toEqual(slideOnly.toSorted())
  })
})

const story = pageNamed("story")

describe("a story keeps clear of the controls a phone draws over it", () => {
  const shape = (y: number) =>
    `insert({ parent: s, kind: "shape", fill: "accent1", box: { x: 200, y: ${String(y)}, w: 400, h: 100 } })`
  const words = (y: number) =>
    `insert({ parent: s, kind: "text", text: "Doors open at nine", size: 40, box: { x: 200, y: ${String(y)}, w: 700, h: 100 } })`
  const inBleed = (y: number) =>
    `const page = insert({ parent: s, kind: "frame", fill: "background2", box: { x: 0, y: 0, w: ${String(story.w)}, h: ${String(story.h)} } })
insert({ parent: page, kind: "text", text: "Doors open at nine", size: 40, box: { x: 200, y: ${String(y)}, w: 700, h: 100 } })`

  it.each([
    { layer: "a shape", band: "top", y: 120, way: "down", script: shape },
    { layer: "a shape", band: "bottom", y: 1700, way: "up", script: shape },
    { layer: "words", band: "top", y: 120, way: "down", script: words },
    { layer: "words", band: "bottom", y: 1700, way: "up", script: words },
    { layer: "words on a full-bleed frame", band: "top", y: 120, way: "down", script: inBleed },
    { layer: "words on a full-bleed frame", band: "bottom", y: 1700, way: "up", script: inBleed },
  ])("names $layer in the $band band and how far to move it, which clears it", async ({ y, way, script }) => {
    const { run, read, result, problems } = await drawn(story, script(y))
    const [named, ...rest] = coded(problems, "safe-area")
    expect(rest).toEqual([])
    expect(named).toMatchObject({ node: result })
    const found = coded((await read()).findings, "safe-area")
    expect(found.map(({ node, note }) => ({ node, note }))).toEqual([{ node: result, note: named!.note }])
    const [, said, far] = named!.note.match(/move it (down|up) (\d+) px/)!
    expect(said).toBe(way)
    const moved = y + (said === "down" ? 1 : -1) * Number(far)
    const after = await run(`update({ target: "${String(result)}", box: { y: ${String(moved)} } })`)
    expect(coded(after.problems ?? [], "safe-area")).toEqual([])
    expect(coded((await read()).findings, "safe-area")).toEqual([])
  })

  it("names the frame that lays a layer out, where moving the layer would do nothing", async () => {
    const { problems } = await drawn(
      story,
      `const f = insert({ parent: s, kind: "frame", name: "Column", box: { x: 0, y: 0, w: ${String(story.w)}, h: ${String(story.h)} }, layout: "column", padding: 60 })
insert({ parent: f, kind: "text", text: "Doors at seven", size: 60 })`,
    )
    const [named] = coded(problems, "safe-area")
    expect(named!.note).toContain('"Column"')
    expect(named!.note).toContain("lays it out; change that frame's padding")
    expect(named!.note).not.toContain("move it")
  })

  it.each([
    ["the whole page, words at the top", 0, story.h, "top", 300],
    ["the whole page, words at the bottom", 0, story.h, "bottom", 1400],
    ["the head of the page", 0, 400, "center", 290],
    ["the foot of the page", 1500, 420, "center", 1400],
  ])("moves the words, not the shape, when a shape fills %s", async (_, y, h, alignV, clear) => {
    const { problems, result, run, read } = await drawn(
      story,
      `insert({ parent: s, kind: "shape", fill: "background2", text: "Hello there", size: 60, alignV: "${alignV}", box: { x: 0, y: ${String(y)}, w: ${String(story.w)}, h: ${String(h)} } })`,
    )
    const [named] = coded(problems, "safe-area")
    expect(named!.note).toContain("replace it with the same shape without text")
    expect(named!.note).not.toContain("move it")
    const after = await run(
      `const s = get().slides[0]
replace({ target: "${String(result)}", kind: "shape", fill: "background2" })
insert({ parent: s, kind: "text", text: "Hello there", size: 60, box: { x: 100, y: ${String(clear)}, w: 800, h: 80 } })`,
    )
    expect(after.problems ?? []).toEqual([])
    expect(coded((await read()).findings, "safe-area")).toEqual([])
  })

  it("leaves a full-bleed background alone", async () => {
    const { problems, read } = await drawn(
      story,
      `insert({ parent: s, kind: "shape", fill: "background2", box: { x: 0, y: 0, w: ${String(story.w)}, h: ${String(story.h)} } })`,
    )
    expect(problems).toEqual([])
    expect(seen(await read())).toEqual([])
  })
})

const text = (words: string, more: string) => `insert({ parent: s, kind: "text", text: "${words}", size: 40, ${more} })`

describe("a page still reports what is physically wrong with it", () => {
  it.each([
    {
      code: "overflow",
      script: `insert({ parent: s, kind: "shape", size: 40, text: "Revenue grew twelve percent across every region this year while costs fell", box: { x: 200, y: 700, w: 400, h: 60 } })`,
    },
    {
      code: "overlap",
      script: `${text("Revenue grew", "box: { x: 200, y: 700, w: 600, h: 60 }")}\n${text("Costs fell", "box: { x: 220, y: 710, w: 600, h: 60 }")}`,
    },
    {
      code: "off-slide",
      script: `insert({ parent: s, kind: "shape", fill: "accent1", box: { x: 900, y: 700, w: 400, h: 100 } })`,
    },
    {
      code: "low-contrast",
      script: text("Revenue grew", `color: "background2", box: { x: 200, y: 700, w: 600, h: 60 }`),
    },
    { code: "broken-word", script: text("Internationalisation", "box: { x: 200, y: 700, w: 200, h: 200 }") },
  ])("names $code", async ({ code, script }) => {
    const { problems, read } = await drawn(pageNamed("square"), script)
    expect(coded(problems, code), JSON.stringify(problems)).toHaveLength(1)
    expect(coded((await read()).findings, code)).toHaveLength(1)
  })
})
