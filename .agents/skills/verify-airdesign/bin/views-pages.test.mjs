import { describe, expect, it } from "vitest"
import { cellOf, rowOf, viewTitles, viewsVerdict } from "./prove-views.mjs"
import { nextCommand, readSetArgs } from "./prove-sets.mjs"
import { askedPages, judgePage, shapesTable } from "./views-pages.mjs"
import { sheetHtml, tileSizes } from "./views-sheet.mjs"

const catalog = "packages/catalog/src"
const formats = "packages/taste/files/variables/formats"
const sized = (w, h, paper = {}) =>
  JSON.stringify({ ...paper, variables: { "layout.slide.w": w, "layout.slide.h": h } })
const slides = {
  [`${catalog}/export-file.ts`]: 'export const exportFormats = ["pdf", "pptx", "png"] as const',
  [`${catalog}/slide-format.ts`]:
    'import { recordOf } from "./wire.js"\nexport const slideFormats = ["wide", "standard"] as const\nexport const read = (raw: unknown) => recordOf(raw)',
}
const products = (page) => `import type { Product } from "@airdesign/doom"
import { type ExportFormat, exportFormats } from "./export-file.js"
import { type PageFormat, pageFormats } from "./page-format.js"
import { type SlideFormat, slideFormats } from "./slide-format.js"
export const productDefaults = {
  deck: { formats: slideFormats, outputs: exportFormats, present: true },
  page: ${page},
} as const satisfies Readonly<Record<Product, unknown>>`
const withPages = (page = "{ formats: pageFormats }") => ({
  ...slides,
  [`${catalog}/page-format.ts`]: 'export const pageFormats = ["a4", "story"] as const',
  [`${catalog}/products.ts`]: products(page),
  [`${formats}/a4.json`]: sized(1414, 2000, { "paper.w": 210, "paper.h": 297 }),
  [`${formats}/story.json`]: sized(1080, 1920),
})
const beforePages = { ...slides, [`${catalog}/products.ts`]: products("{ formats: slideFormats }") }
const asked = (format, head, base = beforePages) =>
  askedPages(
    { format, head: "headheadhead", base: "basebasebase" },
    (ref, file) => (ref === "headheadhead" ? head : base)[file],
  )
const a4 = { name: "a4", w: 1414, h: 2000, paper: { w: 210, h: 297 } }
const story = { name: "story", w: 1080, h: 1920 }

describe("the page sizes --format draws", () => {
  it("takes every size from the head, with its millimetres when it has them", () => {
    expect(asked("all", withPages()).sizes).toEqual([a4, story])
    expect(asked("story", withPages()).sizes).toEqual([story])
  })

  it("names the sizes the head has when one is unknown", () => {
    expect(asked("a4,letter", withPages()).problem).toBe(
      "headheadhe has no page size letter; its page sizes are a4, story",
    )
  })

  it("says a head has no page sizes when a page still takes a slide's", () => {
    expect(asked("all", beforePages).problem).toBe(
      "headheadhe has no page sizes, so --format has nothing to draw; name a commit that has them with --head <commit>",
    )
    expect(asked("all", {}).problem).toMatch(/has no page sizes/)
  })

  it("says it cannot read a catalog it does not understand instead of guessing", () => {
    expect(asked("all", withPages("{ formats: pageFormats, outputs: exportFormats.slice(1) }")).problem).toBe(
      "cannot read the page sizes of headheadhe: packages/catalog/src/products.ts has a CallExpression where a plain value is expected",
    )
  })

  it("offers everything until the head says what a page puts out", () => {
    expect(asked("all", withPages()).absent.after).toEqual([])
    expect(
      asked("all", withPages('{ formats: pageFormats, outputs: ["pdf", "png"], present: false }')).absent.after,
    ).toEqual(["present", "guest", "pptx"])
  })
})

describe("asking for page sizes", () => {
  it("goes with --views, never with --style, and is asked again", () => {
    const flags = readSetArgs(["--views", "bar", "--format", "a4,story", "--head", "abc"])
    expect(nextCommand(flags, { verdict: "NOT PROVEN", boxes: [{ evidence: "interrupted by SIGINT" }] })).toBe(
      "pnpm prove --views bar --format a4,story --head abc",
    )
    expect(() => readSetArgs(["--agents", "--format", "a4"])).toThrow("--format needs --views")
    expect(() => readSetArgs(["--views", "bar", "--format", "a4", "--style", "house"])).toThrow(
      "--format draws each page in its own look; leave out --style",
    )
  })
})

describe("the shape of a page", () => {
  const cell = { picture: "/a.png" }

  it("passes a picture with the page's proportions, within two pixels of the view's own rounding", () => {
    expect(judgePage("server", a4, cell, { w: 200, h: 285 })).toMatchObject({ shape: "200x285 px", faults: [] })
    expect(judgePage("server", a4, cell, { w: 200, h: 286 }).faults).toHaveLength(1)
    const portrait = { name: "portrait", w: 1080, h: 1350 }
    expect(judgePage("grid", portrait, cell, { w: 1018, h: 1268 }).faults).toEqual([])
    expect(judgePage("grid", portrait, cell, { w: 1018, h: 1262 }).faults).toHaveLength(1)
  })

  it("fails a wrong shape and names the view, the size and both shapes", () => {
    const judged = judgePage("grid", story, cell, { w: 640, h: 360 })
    const row = rowOf("grid", ["story"], [{ fresh: "new" }], [judged], [undefined], "sizes")
    expect(row).toMatchObject({
      failed: true,
      verdict: "FAILED: head story: the picture is 640x360 px, expected 640x1138 px (1080x1920)",
    })
    expect(shapesTable([{ ...row, after: [judged] }], [story]).at(-1)).toBe(
      "| Grid view | 640x360 px, expected 640x1138 px (1080x1920) |",
    )
  })

  it("compares a PDF page with the paper in millimetres, and reports it when there is no paper", () => {
    const pdf = { picture: "/a.png", valid: true, why: "1 page", points: { w: 960, h: 1357.9 } }
    expect(judgePage("pdf", a4, pdf, { w: 1280, h: 1811 }).faults).toEqual([
      "the PDF page is 338.7x479.0 mm, expected 210x297 mm",
    ])
    const right = judgePage("pdf", a4, { ...pdf, points: { w: 595.3, h: 841.9 } }, { w: 794, h: 1123 })
    expect(right).toMatchObject({ faults: [], shape: "794x1123 px, 210.0x297.0 mm" })
    const free = judgePage("pdf", story, { ...pdf, points: { w: 960, h: 1706.7 } }, { w: 1280, h: 2276 })
    expect(free).toMatchObject({ faults: [], shape: "1280x2276 px, 338.7x602.1 mm" })
  })
})

describe("an output a page does not have", () => {
  const drawn = { story: { deck: "d", views: { pdf: { file: "/a.pdf" } } } }
  const side = (absent) => ({ key: "after", name: "head 5678", manifest: { styles: drawn }, absent })
  const rowFor = (after) =>
    rowOf("pptx", ["story"], [{ fresh: "new" }], [cellOf(after, "story", "pptx")], [undefined], "sizes")

  it("reads not offered and passes when the head says so", () => {
    const row = rowFor(side(["pptx"]))
    expect(row).toMatchObject({ failed: false, expected: 0, verdict: "not offered", valid: "not offered" })
    const rows = Object.keys(viewTitles).map((view) => ({ ...row, view }))
    expect(viewsVerdict(rows, "/s.png").status).toBe("PASS")
  })

  it("fails when the head offers it and the journey could not reach it", () => {
    expect(rowFor(side([]))).toMatchObject({ failed: true, verdict: "FAILED: head story: pptx was not reached" })
    const lost = { title: "PowerPoint export", after: [{ error: "pptx was not reached" }] }
    expect(shapesTable([lost], [story]).at(-1)).toBe("| PowerPoint export | no picture: pptx was not reached |")
    const unstarted = { title: "PowerPoint export", after: [{ error: "head did not start: build failed", side: true }] }
    expect(shapesTable([unstarted], [story]).at(-1)).toBe("| PowerPoint export | no picture |")
  })
})

describe("the sheet of pages", () => {
  it("draws every page of a row at one scale, no taller than the tallest tile allowed", () => {
    expect(tileSizes([a4, story], 500)).toEqual([
      { w: 354, h: 500 },
      { w: 270, h: 480 },
    ])
    const row = {
      title: "Grid view",
      verdict: "new",
      before: [
        { fresh: "new", caption: "a4", text: "new on head" },
        { fresh: "new", caption: "story", text: "new on head" },
      ],
      after: [
        { picture: "/o/a.png", caption: "a4" },
        { picture: "/o/b.png", caption: "story" },
      ],
    }
    const html = sheetHtml({
      rows: [row],
      styles: ["a4", "story"],
      labels: { title: "t", before: "main 1", after: "head 2" },
      sheetDir: "/o",
      pages: [a4, story],
    })
    expect(html).toContain('<img src="a.png" style="width:339px;height:480px">')
    expect(html).toContain('<img src="b.png" style="width:259px;height:461px">')
    expect(html.match(/new on head/g)).toHaveLength(1)
  })
})
