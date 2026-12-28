import type { Resolved, ResolvedFace } from "@airdesign/doom"
import * as hb from "harfbuzzjs/lazy"
import type { GlyphPaint } from "./glyph-paint.js"
import { glyphReader } from "./glyph-reader.js"
import { emUnits, type Shaped, type Typeface } from "./type-pieces.js"

const axesOf = (variations: string) =>
  [...variations.matchAll(/"(.{4})"\s+(-?[\d.]+)/g)].map(([, axis, value]) => new hb.Variation(axis!, Number(value)))

const faceKey = ({ family, variations }: ResolvedFace) => `${family}\n${variations}`

export function facesIn(layers: readonly Resolved[]): ReadonlyMap<string, ResolvedFace> {
  const found = new Map<string, ResolvedFace>()
  const visit = ({ text, children }: Resolved) => {
    for (const { runs, label } of text?.lines ?? [])
      for (const { face } of [...runs, ...(label === undefined ? [] : [label.run])])
        if (face !== undefined) found.set(face.family, face)
    children.forEach(visit)
  }
  layers.forEach(visit)
  return found
}

type Cut = {
  readonly font: hb.Font
  readonly em: number
  readonly outlines: Map<number, string>
  readonly paints: Map<number, GlyphPaint | undefined> | undefined
}

export async function openTypeface(files: ReadonlyMap<string, Uint8Array>): Promise<Typeface> {
  await hb.initialize()
  const faces = new Map<string, hb.Face>()
  const cuts = new Map<string, Cut>()
  let reader: ReturnType<typeof glyphReader> | undefined

  function faceFor(family: string): hb.Face {
    const held = faces.get(family)
    if (held !== undefined) return held
    const file = files.get(family)
    if (file === undefined) throw new Error(`no font file for ${family}`)
    const face = new hb.Face(new hb.Blob(file), 0)
    faces.set(family, face)
    return face
  }

  function cutOf(face: ResolvedFace): Cut {
    const key = faceKey(face)
    const held = cuts.get(key)
    if (held !== undefined) return held
    const source = faceFor(face.family)
    const font = new hb.Font(source)
    font.setVariations(axesOf(face.variations))
    const colored = source.hasColorPaint() || source.hasColorLayers()
    const cut = { font, em: source.upem, outlines: new Map(), paints: colored ? new Map() : undefined }
    cuts.set(key, cut)
    return cut
  }

  function outline(face: ResolvedFace, glyph: number): string {
    const { font, em, outlines } = cutOf(face)
    const held = outlines.get(glyph)
    if (held !== undefined) return held
    const place = (value: number, at: number) =>
      String(Math.round(((at % 2 === 0 ? value : -value) * emUnits * 100) / em) / 100)
    const drawn = font
      .glyphToJson(glyph)
      .map(({ type, values }) => `${type}${values.map(place).join(" ")}`)
      .join("")
    outlines.set(glyph, drawn)
    return drawn
  }

  function paint(face: ResolvedFace, glyph: number): GlyphPaint | undefined {
    const { font, em, paints } = cutOf(face)
    if (paints === undefined) return undefined
    if (!paints.has(glyph)) paints.set(glyph, (reader ??= glyphReader())(font, glyph, em))
    return paints.get(glyph)
  }

  function shaped(face: ResolvedFace, size: number, text: string, tracking = 0, figures?: "tabular"): Shaped {
    const { font, em } = cutOf(face)
    const buffer = new hb.Buffer()
    buffer.addText(text)
    buffer.guessSegmentProperties()
    hb.shape(font, buffer, figures === "tabular" ? [new hb.Feature("tnum", 1)] : [])
    const places = buffer.getGlyphPositions()
    const unit = size / em
    let wide = 0
    const glyphs = buffer.getGlyphInfos().map(({ codepoint, cluster }, at) => {
      const { xOffset = 0, yOffset = 0, xAdvance = 0 } = places[at]!
      const glyph = {
        id: codepoint,
        x: wide + xOffset * unit,
        y: -yOffset * unit,
        cluster,
        advance: xAdvance * unit + tracking,
      }
      wide += xAdvance * unit + tracking
      return glyph
    })
    return { glyphs, wide }
  }

  return { shaped, outline, paint }
}
