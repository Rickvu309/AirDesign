import bidiFactory from "bidi-js"
import type * as hb from "harfbuzzjs/lazy"
import type { Breaker } from "./icu-breaks.js"
import type { FontLayoutEngine, LayoutFace, LayoutGlyph, LayoutParagraph } from "./layout-contract.js"

type Run = LayoutParagraph["runs"][number]
type ShapeResult = ReturnType<FontLayoutEngine["shapeLine"]>

export type CachedGlyphInfo = { readonly codepoint: number; readonly cluster: number }
export type CachedGlyphPosition = { readonly xAdvance: number; readonly xOffset: number; readonly yOffset: number }
export type CachedItemShape = {
  readonly glyphs: readonly CachedGlyphInfo[]
  readonly positions: readonly CachedGlyphPosition[]
}
export type CachedFaceInterval = {
  readonly start: number
  end: number
  readonly runIndex: number
  readonly faceIndex: number
  readonly ascent: number
  readonly descent: number
}
export type CachedLine = {
  readonly advance: number
  readonly faces: readonly CachedFaceInterval[]
  readonly glyphs: readonly LayoutGlyph[]
  readonly display?: string
}

const maxCachedLines = 1024
const maxCachedItemsPerFont = 1024
const maxCachedGlyphsPerFont = 4096
const maxCachedTextLength = 2048
const ignorable = 1
const emoji = 2
const emojiPresentation = 4
const extendedPictographic = 8
const printableAscii = /^[ -~]*$/u
const bidi = bidiFactory()
const faceKeyCache = new WeakMap<LayoutFace, string>()

function presentation(points: readonly number[], flags: number): "text" | "color" | undefined {
  if ((flags & emoji) !== 0 && points.includes(0xfe0e)) return "text"
  if ((flags & emojiPresentation) !== 0 || ((flags & emoji) !== 0 && points.includes(0xfe0f))) return "color"
  if (points.includes(0x20e3) || ((flags & extendedPictographic) !== 0 && points.includes(0x200d))) return "color"
  return undefined
}

function faceKey(face: LayoutFace): string {
  let key = faceKeyCache.get(face)
  if (key === undefined) {
    const axes = Object.entries(face.axes)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([tag, value]) => `${tag}=${String(value)}`)
      .join(",")
    key = `${face.revision}\u001f${face.sha256}\u001f${String(face.faceIndex)}\u001f${face.presentation ?? ""}\u001f${axes}`
    faceKeyCache.set(face, key)
  }
  return key
}

function levelsKey(levels: Uint8Array, start: number, end: number): string {
  if (levels.length === 0) return "0"
  let allZero = true
  for (let i = start; i < end; i += 1) {
    if ((levels[i] ?? 0) !== 0) {
      allZero = false
      break
    }
  }
  if (allZero) return "0"
  let encoded = ""
  for (let i = start; i < end; i += 1) {
    if (i > start) encoded += ","
    encoded += String(levels[i] ?? 0)
  }
  return encoded
}

type ClusterAnalysis = {
  readonly points: readonly number[]
  readonly visible: readonly number[]
  readonly flags: number
  readonly wanted: "text" | "color" | undefined
  readonly script: string | undefined
}

export type LayoutCache = {
  readonly hasGlyph: (font: hb.Font, cp: number) => boolean
  readonly verticalMetrics: (font: hb.Font) => { readonly ascent: number; readonly descent: number }
  readonly spacingFeaturesFor: (font: hb.Font) => ReadonlySet<string>
  readonly clusterOf: (cluster: string) => ClusterAnalysis
  readonly embedding: (
    text: string,
    direction: LayoutParagraph["direction"],
  ) => { readonly levels: Uint8Array; readonly paragraphs: readonly { readonly level: number }[] } | undefined
  readonly itemKeyFor: (
    line: string,
    from: number,
    length: number,
    scale: number,
    level: number,
    tracking: number,
    figures: Run["figures"],
    script: string | undefined,
    locale: string,
    applySpacing: boolean,
  ) => string | undefined
  readonly getItem: (font: hb.Font, key: string, from: number) => CachedItemShape | undefined
  readonly setItem: (
    font: hb.Font,
    key: string,
    from: number,
    glyphs: readonly CachedGlyphInfo[],
    positions: readonly CachedGlyphPosition[],
  ) => void
  readonly overlappingRuns: (
    runs: readonly Run[],
    range: { readonly start: number; readonly end: number },
  ) => { readonly overlapping: readonly Run[]; readonly firstOverlap: number; readonly contiguous: boolean }
  readonly lineKeyFor: (
    line: string,
    locale: string,
    lineEnding: "plain" | "discretionary-hyphen",
    contextualSpacing: boolean | undefined,
    levels: Uint8Array,
    range: { readonly start: number; readonly end: number },
    overlapping: readonly Run[],
    contiguous: boolean,
    startBoundary: boolean,
    endBoundary: boolean,
  ) => string | undefined
  readonly getLine: (
    key: string,
    overlapping: readonly Run[],
    range: { readonly start: number; readonly end: number },
    source: readonly number[],
    fontFor: (face: LayoutFace) => hb.Font | undefined,
    sourceRange: (start: number, end: number) => { readonly start: number; readonly end: number },
  ) => ShapeResult | undefined
  readonly setLine: (key: string, entry: CachedLine) => void
}

export function createLayoutCache(
  hasAsciiGlyph: (font: hb.Font, cp: number) => boolean,
  breaker: Breaker,
): LayoutCache {
  const itemShapes = new WeakMap<hb.Font, Map<string, CachedItemShape>>()
  const nonAsciiGlyphs = new WeakMap<hb.Font, Map<number, boolean>>()
  const lineShapes = new Map<string, CachedLine>()
  const clusters = new Map<string, ReturnType<typeof analyzeCluster>>()
  const directions = new Map<string, ReturnType<typeof bidi.getEmbeddingLevels>>()

  function analyzeCluster(cluster: string) {
    const points = Array.from(cluster, (char) => char.codePointAt(0)!)
    const properties = points.map(breaker.properties)
    const flags = properties.reduce((found, value) => found | value, 0)
    return {
      points,
      visible: points.filter((_, index) => (properties[index]! & ignorable) === 0),
      flags,
      wanted: presentation(points, flags),
      script: points.map(breaker.script).find((tag) => tag !== undefined),
    }
  }

  function clusterOf(cluster: string) {
    const cached = clusters.get(cluster)
    if (cached !== undefined) return cached
    const analysis = analyzeCluster(cluster)
    if (cluster.length <= 32) {
      if (clusters.size >= 1024) clusters.clear()
      clusters.set(cluster, analysis)
    }
    return analysis
  }

  function embedding(text: string, direction: LayoutParagraph["direction"]) {
    if (direction !== "rtl" && printableAscii.test(text)) return undefined
    const key = direction + ":" + text
    const cached = directions.get(key)
    if (cached !== undefined) return cached
    const analysis = bidi.getEmbeddingLevels(text, direction === "auto" ? undefined : direction)
    if (text.length <= 4096) {
      if (directions.size >= 64) directions.clear()
      directions.set(key, analysis)
    }
    return analysis
  }

  const metrics = new WeakMap<hb.Font, { readonly ascent: number; readonly descent: number }>()

  function verticalMetrics(font: hb.Font) {
    let found = metrics.get(font)
    if (found === undefined) {
      const { upem } = font.face
      font.setScale(upem, upem)
      const { ascender, descender } = font.hExtents()
      found = { ascent: ascender / upem, descent: -descender / upem }
      metrics.set(font, found)
    }
    return found
  }

  const spacingFeatures = new WeakMap<hb.Font, ReadonlySet<string>>()

  function spacingFeaturesFor(font: hb.Font): ReadonlySet<string> {
    let supported = spacingFeatures.get(font)
    if (supported === undefined) {
      supported = new Set(font.face.getTableFeatureTags("GPOS"))
      spacingFeatures.set(font, supported)
    }
    return supported
  }

  function hasGlyph(font: hb.Font, cp: number): boolean {
    if (cp < 128) return hasAsciiGlyph(font, cp)
    let table = nonAsciiGlyphs.get(font)
    if (table === undefined) {
      table = new Map()
      nonAsciiGlyphs.set(font, table)
    }
    const cached = table.get(cp)
    if (cached !== undefined) return cached
    const present = Boolean(font.nominalGlyph(cp))
    if (table.size >= maxCachedGlyphsPerFont) table.clear()
    table.set(cp, present)
    return present
  }

  function itemKeyFor(
    line: string,
    from: number,
    length: number,
    scale: number,
    level: number,
    tracking: number,
    figures: Run["figures"],
    script: string | undefined,
    locale: string,
    applySpacing: boolean,
  ): string | undefined {
    if (length > maxCachedTextLength) return undefined
    const end = from + length
    const pre = from > 0 ? line.slice(Math.max(0, from - 4), from) : ""
    const post = end < line.length ? line.slice(end, Math.min(line.length, end + 4)) : ""
    return `${String(scale)}\u001f${level % 2 === 0 ? "L" : "R"}\u001f${tracking === 0 ? "0" : "1"}\u001f${figures ?? ""}\u001f${script ?? ""}\u001f${locale}\u001f${applySpacing ? "1" : "0"}\u001f${pre}\u001f${post}\u001f${line.slice(from, end)}`
  }

  function getItem(font: hb.Font, key: string, from: number): CachedItemShape | undefined {
    const byFont = itemShapes.get(font)
    const hit = byFont?.get(key)
    if (hit === undefined) return undefined
    byFont!.delete(key)
    byFont!.set(key, hit)
    if (from === 0) return hit
    return {
      glyphs: hit.glyphs.map((glyph) => ({ codepoint: glyph.codepoint, cluster: glyph.cluster + from })),
      positions: hit.positions,
    }
  }

  function setItem(
    font: hb.Font,
    key: string,
    from: number,
    glyphs: readonly CachedGlyphInfo[],
    positions: readonly CachedGlyphPosition[],
  ): void {
    let byFont = itemShapes.get(font)
    if (byFont === undefined) {
      byFont = new Map()
      itemShapes.set(font, byFont)
    } else if (byFont.size >= maxCachedItemsPerFont) {
      const oldest = byFont.keys().next().value
      if (oldest !== undefined) byFont.delete(oldest)
    }
    byFont.set(key, {
      glyphs: glyphs.map((glyph) => ({ codepoint: glyph.codepoint, cluster: glyph.cluster - from })),
      positions: positions.map((pos) => ({ xAdvance: pos.xAdvance, xOffset: pos.xOffset, yOffset: pos.yOffset })),
    })
  }

  function overlappingRuns(runs: readonly Run[], range: { readonly start: number; readonly end: number }) {
    const overlapping: Run[] = []
    let firstOverlap = -1
    let contiguous = true
    let covered = range.start
    for (let i = 0; i < runs.length; i += 1) {
      const run = runs[i]!
      if (run.range.end <= range.start) continue
      if (run.range.start >= range.end) break
      if (firstOverlap === -1) firstOverlap = i
      if (run.range.start > covered) contiguous = false
      covered = Math.max(covered, Math.min(run.range.end, range.end))
      overlapping.push(run)
    }
    if (covered < range.end) contiguous = false
    return { overlapping, firstOverlap, contiguous }
  }

  function lineKeyFor(
    line: string,
    locale: string,
    lineEnding: "plain" | "discretionary-hyphen",
    contextualSpacing: boolean | undefined,
    levels: Uint8Array,
    range: { readonly start: number; readonly end: number },
    overlapping: readonly Run[],
    contiguous: boolean,
    startBoundary: boolean,
    endBoundary: boolean,
  ): string | undefined {
    if (
      !contiguous ||
      overlapping.length === 0 ||
      line.length > maxCachedTextLength ||
      !startBoundary ||
      !endBoundary ||
      line.charCodeAt(0) === 0xd83c
    )
      return undefined
    let runsKey = String(overlapping.length)
    for (const run of overlapping) {
      const relStart = Math.max(run.range.start, range.start) - range.start
      const relEnd = Math.min(run.range.end, range.end) - range.start
      runsKey += `\u001e${String(relStart)}\u001f${String(relEnd)}\u001f${String(run.size)}\u001f${String(run.tracking)}\u001f${run.figures ?? ""}\u001f${run.stack ?? ""}\u001f${String(run.faces.length)}`
      for (const face of run.faces) runsKey += `\u001f${faceKey(face)}`
    }
    return `${locale}\u001d${lineEnding}\u001d${contextualSpacing ? "1" : "0"}\u001d${levelsKey(levels, range.start, range.end)}\u001d${runsKey}\u001d${line}`
  }

  function getLine(
    key: string,
    overlapping: readonly Run[],
    range: { readonly start: number; readonly end: number },
    source: readonly number[],
    fontFor: (face: LayoutFace) => hb.Font | undefined,
    sourceRange: (start: number, end: number) => { readonly start: number; readonly end: number },
  ): ShapeResult | undefined {
    const hit = lineShapes.get(key)
    if (hit === undefined) return undefined
    for (const entry of hit.faces) {
      const face = overlapping[entry.runIndex]?.faces[entry.faceIndex]
      if (face === undefined || fontFor(face) === undefined) return undefined
    }
    lineShapes.delete(key)
    lineShapes.set(key, hit)
    const glyphs =
      range.start === 0 && source.length === 0
        ? hit.glyphs
        : hit.glyphs.map((glyph) => ({
            ...glyph,
            cluster: source[range.start + glyph.cluster] ?? range.start + glyph.cluster,
          }))
    return {
      kind: "shaped",
      range: sourceRange(range.start, range.end),
      advance: hit.advance,
      faces: hit.faces.map((entry) => ({
        range: sourceRange(range.start + entry.start, range.start + entry.end),
        face: overlapping[entry.runIndex]!.faces[entry.faceIndex]!,
        ascent: entry.ascent,
        descent: entry.descent,
      })),
      glyphs,
      ...(hit.display === undefined ? {} : { display: hit.display }),
    }
  }

  function setLine(key: string, entry: CachedLine): void {
    if (lineShapes.size >= maxCachedLines) {
      const oldest = lineShapes.keys().next().value
      if (oldest !== undefined) lineShapes.delete(oldest)
    }
    lineShapes.set(key, entry)
  }

  return {
    hasGlyph,
    verticalMetrics,
    spacingFeaturesFor,
    clusterOf,
    embedding,
    itemKeyFor,
    getItem,
    setItem,
    overlappingRuns,
    lineKeyFor,
    getLine,
    setLine,
  }
}
