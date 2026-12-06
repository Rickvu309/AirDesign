import { readFile } from "node:fs/promises"
import { expect, test } from "vitest"
import { createFontLayout } from "./layout.js"
import { fontRevision } from "./index.js"
import type { LayoutFace, LayoutParagraph, ShapedLine } from "./layout-contract.js"

const file = (path: string) => () => readFile(new URL(path, import.meta.url))
const fonts = {
  narrow: file("../../../apps/api/fonts/LiberationSansNarrow-Regular.ttf"),
  arabic: file("../../../tests/fixtures/fonts/NotoSansArabic-sample.ttf"),
  devanagari: file("../../../tests/fixtures/fonts/NotoSansDevanagari-sample.ttf"),
}

async function faces() {
  const layout = await createFontLayout()
  const prepared = Object.fromEntries(
    await Promise.all(
      Object.entries(fonts).map(async ([key, read]) => [
        key,
        await layout.prepareFace({ revision: fontRevision, key: `glyphs-${key}`, axes: {}, read }),
      ]),
    ),
  ) as Record<keyof typeof fonts, LayoutFace>
  const shape = (
    text: string,
    faces: readonly [LayoutFace, ...LayoutFace[]],
    { tracking = 0, direction = "ltr" }: { tracking?: number; direction?: LayoutParagraph["direction"] } = {},
  ): ShapedLine => {
    const range = { start: 0, end: text.length }
    const line = layout.shapeLine({
      paragraph: {
        text,
        locale: "und",
        direction,
        runs: [{ range, faces, size: 40, tracking }],
        sourceOffsetByTextOffset: Array.from({ length: text.length + 1 }, (_, at) => at),
      },
      range,
      lineEnding: "plain",
    })
    if (line.kind !== "shaped") throw new Error(`${text} did not shape`)
    return line
  }
  return { ...prepared, shape }
}

const total = (line: ShapedLine) => line.glyphs.reduce((sum, glyph) => sum + glyph.advance, 0)

test("glyph advances add up to the line advance and place each glyph after the one before", async () => {
  const { narrow, arabic, devanagari, shape } = await faces()
  const lines = [
    shape("AVATAR office", [narrow]),
    shape("AVATAR office", [narrow], { tracking: 0.37 }),
    shape("بِسْمِ اللَّهِ", [arabic], { direction: "rtl", tracking: 0.37 }),
    shape("नमस्ते हिन्दी", [devanagari], { tracking: -0.4 }),
  ]
  for (const line of lines) {
    expect(total(line)).toBe(line.advance)
    let x = 0
    for (const glyph of line.glyphs) {
      expect(glyph.x).toBe(x)
      x += glyph.advance
    }
  }
  const [plain, tracked] = lines
  expect(tracked!.advance - plain!.advance).toBeCloseTo(0.37 * "AVATAR office".length, 9)
})

test("Arabic marks and Devanagari vowel signs keep their offsets", async () => {
  const { arabic, devanagari, shape } = await faces()
  const marked = shape("بِسْمِ", [arabic], { direction: "rtl" })
  const moved = marked.glyphs.filter((glyph) => glyph.dy !== 0)
  expect(moved.length).toBeGreaterThanOrEqual(3)
  expect(marked.glyphs.filter((glyph) => glyph.advance === 0).length).toBeGreaterThanOrEqual(3)
  const candrabindu = shape("क्षँ", [devanagari]).glyphs.at(-1)
  expect(candrabindu).toMatchObject({ advance: 0, dy: 0 })
  expect(candrabindu?.dx).toBeGreaterThan(0.4)
  const reordered = shape("कि", [devanagari])
  expect(reordered.glyphs).toHaveLength(2)
  expect(reordered.glyphs.map((glyph) => glyph.cluster)).toEqual([0, 0])
})

test("right-to-left text lists glyphs from left to right with each embedded run in place", async () => {
  const { narrow, arabic, shape } = await faces()
  const rtl = shape("مرحبا", [arabic], { direction: "rtl" })
  const clusters = (line: ShapedLine) => [...new Set(line.glyphs.map((glyph) => glyph.cluster))]
  expect(clusters(rtl)).toEqual([4, 3, 2, 1, 0])
  const inLatin = shape("AB مرحبا CD", [narrow, arabic])
  expect(clusters(inLatin)).toEqual([0, 1, 2, 7, 6, 5, 4, 3, 8, 9, 10])
  const inArabic = shape("مرحبا AB", [narrow, arabic], { direction: "rtl" })
  expect(clusters(inArabic)).toEqual([6, 7, 5, 4, 3, 2, 1, 0])
  expect(inArabic.faces.map(({ face }) => face)).toEqual([arabic, narrow])
})

test("each face on a line carries its ascent and descent per em", async () => {
  const { narrow, arabic, shape } = await faces()
  const line = shape("AB مرحبا", [narrow, arabic])
  expect(line.faces.map(({ ascent, descent }) => [ascent, descent])).toEqual([
    [1491 / 2048, 431 / 2048],
    [1.374, 0.738],
  ])
})
