import * as hb from "harfbuzzjs/lazy"
import type { FontLayoutEngine, LayoutFace, LayoutGlyph, LayoutParagraph } from "./layout-contract.js"

const printableAscii = /^[ -~]*$/u
const asciiLetters = /[A-Za-z]/
const scalePerPx = 65536
const maxAsciiShapes = 512

type Run = LayoutParagraph["runs"][number]
type VerticalMetrics = { readonly ascent: number; readonly descent: number }
type AsciiShape = {
  readonly advance: number
  readonly glyphs: readonly LayoutGlyph[]
  readonly metrics: VerticalMetrics
}
type ShapeResult = ReturnType<FontLayoutEngine["shapeLine"]>

export type AsciiShaper = {
  readonly hasAsciiGlyph: (font: hb.Font, cp: number) => boolean
  readonly shapeAsciiLine: (
    paragraph: LayoutParagraph,
    range: { readonly start: number; readonly end: number },
    line: string,
    fontFor: (face: LayoutFace) => hb.Font | undefined,
    sourceRange: (start: number, end: number) => { readonly start: number; readonly end: number },
  ) => ShapeResult | undefined
}

export function createAsciiShaper({
  buffer,
  noLigatures,
  tabularFigures,
  verticalMetrics,
  trackingByGlyph,
}: {
  readonly buffer: hb.Buffer
  readonly noLigatures: readonly hb.Feature[]
  readonly tabularFigures: hb.Feature
  readonly verticalMetrics: (font: hb.Font) => VerticalMetrics
  readonly trackingByGlyph: (
    shaped: readonly { readonly cluster: number }[],
    tracked: readonly number[],
    lineStart: number,
    tracking: number,
  ) => readonly number[]
}): AsciiShaper {
  const asciiGlyphs = new WeakMap<hb.Font, Uint8Array>()
  const asciiShapes = new WeakMap<hb.Font, Map<string, AsciiShape>>()

  function hasAsciiGlyph(font: hb.Font, cp: number): boolean {
    let table = asciiGlyphs.get(font)
    if (table === undefined) {
      table = new Uint8Array(128)
      asciiGlyphs.set(font, table)
    }
    const state = table[cp]!
    if (state !== 0) return state === 2
    const present = Boolean(font.nominalGlyph(cp))
    table[cp] = present ? 2 : 1
    return present
  }

  function shapeAsciiLine(
    paragraph: LayoutParagraph,
    range: { readonly start: number; readonly end: number },
    line: string,
    fontFor: (face: LayoutFace) => hb.Font | undefined,
    sourceRange: (start: number, end: number) => { readonly start: number; readonly end: number },
  ): ShapeResult | undefined {
    const { text, locale, sourceOffsetByTextOffset: source } = paragraph
    if (paragraph.runs.length !== 1 || paragraph.direction === "rtl" || !printableAscii.test(text)) return undefined
    const run: Run = paragraph.runs[0]!
    const face = run.faces[0]
    if (
      run.range.start > range.start ||
      run.range.end < range.end ||
      face === undefined ||
      face.presentation === "color"
    )
      return undefined
    const font = fontFor(face)
    if (font === undefined) return { kind: "pending", range: sourceRange(range.start, range.end), face }
    for (let i = 0; i < line.length; i += 1) if (!hasAsciiGlyph(font, line.charCodeAt(i))) return undefined
    const script = asciiLetters.test(line) ? "Latn" : undefined
    const scale = Math.round(run.size * scalePerPx)
    let byFont = asciiShapes.get(font)
    if (byFont === undefined) {
      byFont = new Map()
      asciiShapes.set(font, byFont)
    }
    const shapeKey = `${String(scale)}|${String(run.tracking)}|${run.figures ?? ""}|${script ?? ""}|${locale}|${line}`
    let entry = byFont.get(shapeKey)
    if (entry === undefined) {
      buffer.reset()
      buffer.addText(line, 0, line.length)
      buffer.setDirection(hb.Direction.LTR)
      buffer.setLanguage(locale)
      if (script !== undefined) buffer.setScript(script)
      buffer.guessSegmentProperties()
      font.setScale(scale, scale)
      const features = run.tracking === 0 ? [] : [...noLigatures]
      if (run.figures === "tabular") features.push(tabularFigures)
      hb.shape(font, buffer, features)
      const shaped = buffer.getGlyphInfos()
      if (shaped.some((glyph) => glyph.codepoint === 0)) return undefined
      const positions = buffer.getGlyphPositions()
      const tracked = run.tracking === 0 ? [] : Array.from({ length: line.length }, (_, at) => at)
      const spacing = trackingByGlyph(shaped, tracked, 0, run.tracking)
      const baseGlyphs: LayoutGlyph[] = []
      let advance = 0
      for (let i = 0; i < shaped.length; i += 1) {
        const glyph = shaped[i]!
        const pos = positions[i]!
        const glyphAdvance = pos.xAdvance / scalePerPx + (spacing[i] ?? 0)
        baseGlyphs.push({
          cluster: glyph.cluster,
          id: glyph.codepoint,
          x: advance,
          advance: glyphAdvance,
          dx: pos.xOffset / scalePerPx,
          dy: pos.yOffset / scalePerPx,
        })
        advance += glyphAdvance
      }
      entry = { advance, glyphs: baseGlyphs, metrics: verticalMetrics(font) }
      if (byFont.size >= maxAsciiShapes) {
        const oldest = byFont.keys().next().value
        if (oldest !== undefined) byFont.delete(oldest)
      }
      byFont.set(shapeKey, entry)
    }
    const lineRange = sourceRange(range.start, range.end)
    const glyphs =
      range.start === 0 && source.length === 0
        ? entry.glyphs
        : entry.glyphs.map((glyph) => ({
            ...glyph,
            cluster: source[range.start + glyph.cluster] ?? range.start + glyph.cluster,
          }))
    return {
      kind: "shaped",
      range: lineRange,
      advance: entry.advance,
      faces: [{ range: lineRange, face, ...entry.metrics }],
      glyphs,
    }
  }

  return { hasAsciiGlyph, shapeAsciiLine }
}
