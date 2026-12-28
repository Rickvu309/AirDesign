import * as hb from "harfbuzzjs/lazy"
import { createAsciiShaper } from "./ascii-shape.js"
import { type Breaker, loadBreaker, localDictionaries, readDictionary } from "./icu-breaks.js"
import { type CachedFaceInterval, type CachedItemShape, createLayoutCache } from "./layout-cache.js"
import {
  type FontLayoutEngine,
  type LayoutFace,
  type LayoutGlyph,
  type LayoutParagraph,
  fontLayoutRevision,
} from "./layout-contract.js"
import { LayoutFaces } from "./layout-faces.js"
import { flowWith } from "./layout-flow.js"
import type { DictionaryScript } from "./script-fonts.js"

type Run = LayoutParagraph["runs"][number]
type Item = {
  readonly start: number
  end: number
  readonly run: Run
  readonly runIndex: number
  readonly faceIndex: number
  readonly level: number
  readonly face: LayoutFace
  readonly provisional?: true
  script: string | undefined
  readonly tracked: number[]
}

const faceBudget = 48 * 1024 * 1024
const pinnedFaceCap = 128 * 1024 * 1024
const scalePerPx = 65536
const emoji = 2
type Loading = {
  readonly engine: Promise<FontLayoutEngine>
  readonly breaker: Promise<Breaker>
  readonly dictionaries: Map<DictionaryScript, Promise<void>>
}

let loading: Loading | undefined

function firstAfter(offsets: readonly number[], at: number): number {
  let low = 0
  let high = offsets.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (offsets[mid]! <= at) low = mid + 1
    else high = mid
  }
  return low
}

function sameFace(a: LayoutFace, b: LayoutFace): boolean {
  if (a === b) return true
  if (
    a.revision !== b.revision ||
    a.sha256 !== b.sha256 ||
    a.faceIndex !== b.faceIndex ||
    a.presentation !== b.presentation
  )
    return false
  const axes = Object.entries(a.axes)
  return axes.length === Object.keys(b.axes).length && axes.every(([tag, value]) => b.axes[tag] === value)
}

function sameMetrics(a: Run, b: Run): boolean {
  return (
    a.size === b.size &&
    a.tracking === b.tracking &&
    a.figures === b.figures &&
    a.stack === b.stack &&
    a.faces.length === b.faces.length &&
    a.faces.every((face, index) => sameFace(face, b.faces[index]!))
  )
}

function shapingRuns(runs: LayoutParagraph["runs"]): readonly Run[] {
  const joined: Run[] = []
  for (const run of runs) {
    const previous = joined.at(-1)
    if (previous !== undefined && previous.range.end === run.range.start && sameMetrics(previous, run)) {
      joined[joined.length - 1] = { ...previous, range: { start: previous.range.start, end: run.range.end } }
    } else joined.push(run)
  }
  return joined
}

function trackingByGlyph(
  shaped: readonly { readonly cluster: number }[],
  tracked: readonly number[],
  lineStart: number,
  tracking: number,
): readonly number[] {
  const spacing: number[] = []
  if (tracking === 0) return spacing
  const ends = new Map<number, number>()
  for (const [at, glyph] of shaped.entries()) ends.set(glyph.cluster, at)
  const starts = [...ends.keys()].sort((a, b) => a - b)
  for (const offset of tracked) {
    const cluster = starts[firstAfter(starts, offset - lineStart) - 1]
    const at = cluster === undefined ? undefined : ends.get(cluster)
    if (at !== undefined) spacing[at] = (spacing[at] ?? 0) + tracking
  }
  return spacing
}

function visualOrder<Item extends { readonly level: number }>(items: readonly Item[]): readonly Item[] {
  if (items.every((item) => item.level === 0)) return items
  const order = [...items]
  const levels = items.map((item) => item.level)
  const highest = Math.max(...levels)
  const lowest = Math.min(...levels)
  for (let level = highest; level >= lowest + (lowest % 2 === 0 ? 1 : 0); level--) {
    for (let at = 0; at < order.length;) {
      if (order[at]!.level < level) {
        at++
        continue
      }
      let end = at
      while (end < order.length && order[end]!.level >= level) end++
      order.splice(at, end - at, ...order.slice(at, end).reverse())
      at = end
    }
  }
  return order
}

function startLayout(): Loading {
  const breaker = loadBreaker()
  const engine = initializeLayout(breaker).catch((error: unknown) => {
    loading = undefined
    throw error
  })
  return { engine, breaker, dictionaries: new Map() }
}

function addDictionary({ breaker, dictionaries }: Loading, script: DictionaryScript): Promise<void> {
  let adding = dictionaries.get(script)
  if (adding === undefined) {
    adding = Promise.all([breaker, readDictionary(script)])
      .then(([breaks, dictionary]) => breaks.addDictionary(script, dictionary))
      .catch((error: unknown) => {
        dictionaries.delete(script)
        throw error
      })
    dictionaries.set(script, adding)
  }
  return adding
}

export async function createFontLayout(
  scripts: readonly DictionaryScript[] = localDictionaries,
): Promise<FontLayoutEngine> {
  const current = (loading ??= startLayout())
  const [engine] = await Promise.all([current.engine, ...scripts.map((script) => addDictionary(current, script))])
  return engine
}

async function initializeLayout(loadingBreaker: Promise<Breaker>): Promise<FontLayoutEngine> {
  const [, breaker] = await Promise.all([hb.initialize(), loadingBreaker])
  if (hb.versionString() !== fontLayoutRevision.harfBuzz) throw new Error("HarfBuzz revision changed")
  const faces = new LayoutFaces(faceBudget, pinnedFaceCap)
  const buffer = new hb.Buffer()
  const noLigatures = ["liga", "clig"].map((tag) => new hb.Feature(tag, 0, 0, 0xffffffff))
  const contextualSpacing = new hb.Feature("chws", 1, 0, 0xffffffff)
  const tabularFigures = new hb.Feature("tnum", 1, 0, 0xffffffff)
  const paragraphs = new WeakMap<
    LayoutParagraph,
    {
      readonly graphemes: readonly number[]
      readonly levels: Uint8Array
      readonly runs: readonly Run[]
    }
  >()

  let hasAsciiGlyph: (font: hb.Font, cp: number) => boolean = (font, cp) => Boolean(font.nominalGlyph(cp))
  const cache = createLayoutCache((font, cp) => hasAsciiGlyph(font, cp), breaker)
  const { clusterOf, embedding, verticalMetrics } = cache
  const ascii = createAsciiShaper({
    buffer,
    noLigatures,
    tabularFigures,
    verticalMetrics,
    trackingByGlyph,
  })
  hasAsciiGlyph = ascii.hasAsciiGlyph
  const { shapeAsciiLine } = ascii

  function shape(
    font: hb.Font,
    item: Item,
    line: string,
    start: number,
    locale: string,
    spacing = false,
  ): CachedItemShape {
    const from = item.start - start
    const length = item.end - item.start
    const end = from + length
    const scale = Math.round(item.run.size * scalePerPx)
    const applySpacing = spacing && /[\u2018-\u201f\u3000-\u303f\uff00-\uffef]/u.test(line)
    const itemKey = cache.itemKeyFor(
      line,
      from,
      length,
      scale,
      item.level,
      item.run.tracking,
      item.run.figures,
      item.script,
      locale,
      applySpacing,
    )
    if (itemKey !== undefined) {
      const hit = cache.getItem(font, itemKey, from)
      if (hit !== undefined) return hit
    }
    buffer.reset()
    buffer.addText(line, from, length)
    buffer.setDirection(item.level % 2 === 0 ? hb.Direction.LTR : hb.Direction.RTL)
    buffer.setLanguage(locale)
    if (item.script !== undefined) buffer.setScript(item.script)
    buffer.guessSegmentProperties()
    font.setScale(scale, scale)
    const features = item.run.tracking === 0 ? [] : [...noLigatures]
    if (item.run.figures === "tabular") features.push(tabularFigures)
    if (applySpacing) {
      const supported = cache.spacingFeaturesFor(font)
      if (supported.has("halt")) {
        if (supported.has("chws")) features.push(contextualSpacing)
        const open = /[（［｛〔〈《「『【〘〖〝]/u
        const close = /[、。，．！？：；）］｝〕〉》」』】〙〗〟]/u
        for (let at = from; at < end; at++) {
          const char = line[at]!
          const previous = line[at - 1] ?? ""
          const next = line[at + 1] ?? ""
          if (
            (open.test(char) &&
              (at === from || !supported.has("chws")) &&
              (open.test(previous) || close.test(previous))) ||
            (close.test(char) && (at === end - 1 || !supported.has("chws")) && close.test(next))
          )
            features.push(new hb.Feature("halt", 1, at, at + 1))
        }
      }
    }
    hb.shape(font, buffer, features)
    const glyphs = buffer.getGlyphInfos()
    const positions = buffer.getGlyphPositions()
    if (itemKey !== undefined) cache.setItem(font, itemKey, from, glyphs, positions)
    return { glyphs, positions }
  }

  const leftToRight = new Uint8Array()

  const shapeLine: FontLayoutEngine["shapeLine"] = ({
    paragraph,
    range,
    lineEnding,
    missingFace,
    contextualSpacing,
  }) => {
    const { text, locale, sourceOffsetByTextOffset: source } = paragraph
    const sourceRange = (start: number, end: number) => ({ start: source[start] ?? start, end: source[end] ?? end })
    const items: Item[] = []
    const fonts = new Map<LayoutFace, hb.Font>()
    const fontFor = (face: LayoutFace) => {
      const cached = fonts.get(face)
      if (cached !== undefined) return cached
      const font = faces.font(face)
      if (font !== undefined) fonts.set(face, font)
      return font
    }
    const line = text.slice(range.start, range.end)
    let display = line
    if (line.length === 0)
      return { kind: "shaped", range: sourceRange(range.start, range.end), advance: 0, faces: [], glyphs: [] }
    const fast = shapeAsciiLine(paragraph, range, line, fontFor, sourceRange)
    if (fast !== undefined) return fast
    let prepared = paragraphs.get(paragraph)
    if (prepared === undefined) {
      prepared = {
        graphemes: breaker.graphemes(text),
        levels: embedding(text, paragraph.direction)?.levels ?? leftToRight,
        runs: shapingRuns(paragraph.runs),
      }
      paragraphs.set(paragraph, prepared)
    }
    const { graphemes, levels, runs } = prepared
    const { overlapping, firstOverlap, contiguous } = cache.overlappingRuns(runs, range)
    const lineKey = cache.lineKeyFor(
      line,
      locale,
      lineEnding,
      contextualSpacing,
      levels,
      range,
      overlapping,
      contiguous,
      graphemes[firstAfter(graphemes, range.start) - 1] === range.start,
      graphemes[firstAfter(graphemes, range.end) - 1] === range.end,
    )
    if (lineKey !== undefined) {
      const hit = cache.getLine(lineKey, overlapping, range, source, fontFor, sourceRange)
      if (hit !== undefined) return hit
    }
    let cacheable = lineKey !== undefined
    let runAt = firstOverlap >= 0 ? firstOverlap : 0
    let script: string | undefined
    for (let at = firstAfter(graphemes, range.start); at < graphemes.length; at++) {
      const start = Math.max(range.start, graphemes[at - 1]!)
      if (start >= range.end) break
      const end = Math.min(graphemes[at]!, range.end)
      const cluster = clusterOf(text.slice(start, end))
      const { flags, wanted } = cluster
      script = cluster.script ?? script
      for (let from = start; from < end;) {
        while (runs[runAt] !== undefined && runs[runAt]!.range.end <= from) runAt++
        const run = runs[runAt]
        if (run === undefined || run.range.start > from) return { kind: "unserved", range: sourceRange(from, end) }
        const runIndex = firstOverlap >= 0 ? runAt - firstOverlap : -1
        const to = Math.min(end, run.range.end)
        const { points, visible } = from === start && to === end ? cluster : clusterOf(text.slice(from, to))
        const tracked = visible.length > 0 && from === start ? [from] : []
        const level = levels[from] ?? 0
        const fallback = () => run.fallback?.(text.slice(from, to), wanted) ?? []
        const ordered =
          wanted === "color"
            ? [
                ...run.faces.filter((face) => face.presentation === "color"),
                ...run.faces.filter((face) => face.presentation !== "color"),
              ]
            : run.faces
        let selected: Item | undefined
        function* colorFirst() {
          yield* fallback()
          yield* ordered
        }
        let offered: Iterable<LayoutFace | "loading"> =
          wanted === "color" && !ordered.some((face) => face.presentation === "color") ? colorFirst() : ordered
        for (let attempt = 0; attempt < 2; attempt++) {
          for (const face of offered) {
            if (face === "loading") {
              if (missingFace !== undefined)
                selected = {
                  start: from,
                  end: to,
                  run,
                  runIndex,
                  faceIndex: -1,
                  level,
                  script,
                  face: missingFace,
                  tracked,
                  provisional: true,
                }
              break
            }
            if (
              (wanted === "text" && face.presentation === "color") ||
              ((flags & emoji) !== 0 && points.includes(0xfe0f) && face.presentation !== "color")
            )
              continue
            const font = fontFor(face)
            if (font === undefined) return { kind: "pending", range: sourceRange(start, end), face }
            const faceIndex = attempt === 0 ? run.faces.indexOf(face) : -1
            const item: Item = { start: from, end: to, run, runIndex, faceIndex, level, script, face, tracked }
            const variationMissing = points.some((cp, index) => {
              const selector = (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef)
              if (!selector || index === 0 || (wanted !== undefined && (cp === 0xfe0e || cp === 0xfe0f))) return false
              return !font.variationGlyph(points[index - 1]!, cp)
            })
            if (variationMissing) continue
            const explicitSequence =
              wanted === "color" &&
              points.length > 1 &&
              (points.includes(0x200d) ||
                points.includes(0x20e3) ||
                points.some(
                  (cp) =>
                    (cp >= 0x1f1e6 && cp <= 0x1f1ff) ||
                    (cp >= 0x1f3fb && cp <= 0x1f3ff) ||
                    (cp >= 0xe0020 && cp <= 0xe007f),
                ))
            if (explicitSequence && face.presentation !== "color") continue
            const mapped = visible.every((cp) => cache.hasGlyph(font, cp))
            if (!mapped || explicitSequence) {
              const probe = shape(font, item, line, range.start, locale).glyphs
              if (
                probe.length === 0 ||
                probe.some((glyph) => glyph.codepoint === 0) ||
                (explicitSequence && probe.length !== 1)
              )
                continue
            }
            selected = item
            break
          }
          if (selected !== undefined || wanted === "color" || run.fallback === undefined) break
          offered = fallback()
        }
        if (selected === undefined) {
          if (missingFace === undefined) return { kind: "unserved", range: sourceRange(start, end) }
          display =
            display.slice(0, from - range.start) +
            "?" +
            "\u2060".repeat(to - from - 1) +
            display.slice(to - range.start)
          selected = { start: from, end: to, run, runIndex, faceIndex: -1, level, script, face: missingFace, tracked }
        }
        if (selected.provisional === true || selected.faceIndex < 0 || selected.runIndex < 0) cacheable = false
        const last = items.at(-1)
        if (
          last !== undefined &&
          sameFace(last.face, selected.face) &&
          last.provisional === selected.provisional &&
          sameMetrics(last.run, run) &&
          last.level === level &&
          (last.script === script || last.script === undefined)
        ) {
          last.end = to
          last.script = script
          last.tracked.push(...tracked)
        } else items.push(selected)
        from = to
      }
    }
    const last = items.at(-1)
    const lastFont = last === undefined ? undefined : fontFor(last.face)
    const shown =
      lineEnding === "discretionary-hyphen" && display.endsWith("\u00ad") && lastFont !== undefined
        ? display.slice(0, -1) + (cache.hasGlyph(lastFont, 0x2010) ? "‐" : "-")
        : display
    const shapedItems: {
      readonly level: number
      readonly glyphs: { -readonly [Key in keyof LayoutGlyph]: number }[]
    }[] = []
    const intervals: { range: { start: number; end: number }; face: LayoutFace; ascent: number; descent: number }[] = []
    const cachedFaces: CachedFaceInterval[] = []
    for (const item of items) {
      const font = fontFor(item.face)
      if (font === undefined) return { kind: "pending", range: sourceRange(item.start, item.end), face: item.face }
      const { glyphs: shaped, positions } = shape(font, item, shown, range.start, locale, contextualSpacing)
      const missing = shaped.find((glyph) => glyph.codepoint === 0)
      if (missing !== undefined && !item.provisional) {
        const endAt = firstAfter(graphemes, range.start + missing.cluster)
        return {
          kind: "unserved",
          range: sourceRange(graphemes[endAt - 1] ?? item.start, graphemes[endAt] ?? item.end),
        }
      }
      const spacing = trackingByGlyph(shaped, item.tracked, range.start, item.run.tracking)
      shapedItems.push({
        level: item.level,
        glyphs: shaped.map((glyph, at) => ({
          cluster: glyph.cluster,
          id: glyph.codepoint,
          x: 0,
          advance: positions[at]!.xAdvance / scalePerPx + (spacing[at] ?? 0),
          dx: positions[at]!.xOffset / scalePerPx,
          dy: positions[at]!.yOffset / scalePerPx,
        })),
      })
      const previous = intervals.at(-1)
      if (previous !== undefined && sameFace(previous.face, item.face)) {
        previous.range.end = source[item.end] ?? item.end
        if (cacheable) cachedFaces[cachedFaces.length - 1]!.end = item.end - range.start
      } else {
        const faceMetrics = verticalMetrics(font)
        intervals.push({ range: sourceRange(item.start, item.end), face: item.face, ...faceMetrics })
        if (cacheable)
          cachedFaces.push({
            start: item.start - range.start,
            end: item.end - range.start,
            runIndex: item.runIndex,
            faceIndex: item.faceIndex,
            ...faceMetrics,
          })
      }
    }
    const relativeGlyphs: LayoutGlyph[] = []
    let advance = 0
    for (const item of visualOrder(shapedItems))
      for (const glyph of item.glyphs) {
        glyph.x = advance
        advance += glyph.advance
        relativeGlyphs.push(glyph)
      }
    if (cacheable && lineKey !== undefined)
      cache.setLine(lineKey, {
        advance,
        faces: cachedFaces,
        glyphs: relativeGlyphs,
        ...(shown === line ? {} : { display: shown }),
      })
    const glyphs =
      range.start === 0 && source.length === 0
        ? relativeGlyphs
        : relativeGlyphs.map((glyph) => ({
            ...glyph,
            cluster: source[range.start + glyph.cluster] ?? range.start + glyph.cluster,
          }))
    return {
      kind: "shaped",
      range: sourceRange(range.start, range.end),
      advance,
      faces: intervals,
      glyphs,
      ...(shown === line ? {} : { display: shown }),
    }
  }

  return {
    breaks: breaker.breaks,
    shapeLine,
    prepareFace: (asset) => faces.prepare(asset),
    pinFace: (revision, key, priority) => faces.pin(revision, key, priority),
    hasFace: (face) => faces.has(face),
    cache: () => faces.cache(),
    flow: flowWith({ breaks: breaker.breaks, shapeLine }, (text) =>
      (embedding(text, "auto")?.paragraphs[0]?.level ?? 0) === 1 ? "rtl" : "ltr",
    ),
  }
}
