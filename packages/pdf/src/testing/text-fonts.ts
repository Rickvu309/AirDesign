import type * as doom from "@airdesign/doom"
import * as hb from "harfbuzzjs"
import { loadSubsetter } from "../subset.js"
import { blackHex } from "./colors-art.js"
import { node } from "./read-pdf.js"

type Glyph = NonNullable<doom.ResolvedRun["glyphs"]>[number]

declare const process: {
  getBuiltinModule: (name: "node:fs") => { readFileSync: (file: URL) => Uint8Array }
}

const repo = new URL("../../../../", import.meta.url)
const read = (path: string) => process.getBuiltinModule("node:fs").readFileSync(new URL(path, repo))

export const fontFiles = {
  geist: "apps/api/fonts/Geist[wght].ttf",
  narrow: "apps/api/fonts/LiberationSansNarrow-Regular.ttf",
  arabic: "tests/fixtures/fonts/NotoSansArabic-sample.ttf",
  devanagari: "tests/fixtures/fonts/NotoSansDevanagari-sample.ttf",
} as const

export type TestFont = keyof typeof fontFiles

export const testSubsetter = await loadSubsetter(
  read("node_modules/harfbuzzjs/dist/harfbuzz-subset.wasm") as Uint8Array<ArrayBuffer>,
)

export const loadTestFont = (face: doom.ResolvedFace): Promise<Uint8Array> =>
  Promise.resolve(read(fontFiles[face.family as TestFont]))

export type Shaping = {
  readonly font?: TestFont
  readonly size?: number
  readonly weight?: number
  readonly box?: doom.Resolved["box"]
  readonly run?: Partial<doom.ResolvedRun>
  readonly line?: Partial<doom.ResolvedLine>
  readonly overflow?: "clip"
}

export function shapedGlyphs(text: string, font: TestFont, size: number, weight: number): Glyph[] {
  const blob = new hb.Blob(read(fontFiles[font]))
  const face = new hb.Face(blob, 0)
  const shaper = new hb.Font(face)
  shaper.setVariations([new hb.Variation("wght", weight)])
  const buffer = new hb.Buffer()
  buffer.addText(text)
  buffer.guessSegmentProperties()
  hb.shape(shaper, buffer)
  const scale = size / face.upem
  const positions = buffer.getGlyphPositions()
  let x = 0
  const glyphs = buffer.getGlyphInfos().map((info, at) => {
    const { xAdvance, xOffset, yOffset } = positions[at]!
    const glyph = {
      id: info.codepoint,
      cluster: info.cluster,
      x,
      advance: xAdvance * scale,
      dx: xOffset * scale,
      dy: yOffset * scale,
    }
    x += glyph.advance
    return glyph
  })
  shaper.dispose()
  face.dispose()
  blob.dispose()
  return glyphs
}

export function textNode(id: string, text: string, shaping: Shaping = {}): doom.Resolved {
  const { font = "geist", size = 40, weight = 400 } = shaping
  const glyphs = shapedGlyphs(text, font, size, weight)
  const ink = glyphs.reduce((sum, glyph) => sum + glyph.advance, 0)
  const box = shaping.box ?? { x: 0, y: 0, w: 400, h: 100, rotation: 0, flipH: false, flipV: false }
  const run: doom.ResolvedRun = {
    text,
    size,
    font: "Test",
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    color: blackHex,
    tracking: 0,
    face: { family: font, weight, style: "normal", variations: font === "geist" ? `"wght" ${String(weight)}` : "" },
    glyphs,
    ...shaping.run,
  }
  const line: doom.ResolvedLine = {
    start: 0,
    end: text.length,
    x: 0,
    y: 0,
    w: box.w,
    h: Math.round(size * 1.2),
    baseline: size,
    ink,
    align: "left",
    runs: [run],
    ...shaping.line,
  }
  return node(id, { box, text: { lines: [line], ...(shaping.overflow === undefined ? {} : { overflow: "clip" }) } })
}
