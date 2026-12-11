import { graphemes } from "../model/index.js"
import {
  type FontWidths,
  type Glyph,
  type LineSpan,
  fitSlack,
  fontFace,
  isCjk,
  spansOf,
  wordBoundary,
} from "./line-breaks.js"
import { paintedFace } from "../model/index.js"
import { listNumbers } from "../model/index.js"
import { resolveColor } from "../model/index.js"
import type { Px } from "../model/index.js"
import { lineBaseline } from "./line-baseline.js"
import type { ResolvedLine } from "../model/index.js"
import {
  type Cased,
  type CasedLook,
  type MeasureParagraph,
  type ProbedRun,
  type ShapedParagraph,
  type Styled,
  shapedRuns,
} from "./shaped-runs.js"
import type { Para, Span, Text } from "../model/index.js"
import { estimateAdvance } from "./text-estimate.js"
import { type Theme, textFont } from "../model/index.js"

type WordFit = { readonly w: Px; readonly h: Px }
export type Measured = {
  readonly w: Px
  readonly h: Px
  readonly lines: readonly ResolvedLine[]
  readonly wordFit?: WordFit
}
export type Measure = (text: Text, theme: Theme, width: Px | null, fit?: "two-lines") => Measured

export type MeasureProbe = (
  paragraph: MeasureParagraph & {
    readonly lines: readonly Pick<ResolvedLine, "start" | "end" | "ink">[]
  },
) => void

export type MeasureLayout = (
  paragraph: MeasureParagraph & {
    readonly emergency: boolean
    readonly twoLines: boolean
    readonly pretty?: boolean
  },
) => ShapedParagraph | undefined

const fallbackAdvance = 0.55
const listStep = 1.2
const bulletMarks = ["•", "–"] as const
const space = " "

type Base = CasedLook & { readonly lineHeight: number; readonly styleWeight: number; readonly styleFont: string }

const baseLook = (text: Text, theme: Theme): Base => {
  const style = theme.textStyles[text.style]
  const styleFont = textFont(text, theme)
  const painted = paintedFace(styleFont, style.weight, undefined)
  return {
    size: style.size,
    font: painted.font,
    bold: painted.bold,
    italic: false,
    underline: false,
    strike: false,
    color: theme.colors.text,
    tracking: style.tracking,
    case: style.case ?? null,
    lineHeight: style.lineHeight,
    styleWeight: style.weight,
    styleFont,
  }
}

function lookOf(span: Span | undefined, base: Base, theme: Theme): CasedLook {
  const { lineHeight: _lineHeight, styleWeight, styleFont, ...look } = base
  if (span === undefined) return look
  const painted = paintedFace(span.font ?? styleFont, styleWeight, span.bold)
  return {
    ...look,
    bold: painted.bold,
    ...(span.italic === undefined ? {} : { italic: span.italic }),
    ...(span.underline === undefined ? {} : { underline: span.underline }),
    ...(span.strike === undefined ? {} : { strike: span.strike }),
    ...(span.size === undefined ? {} : { size: span.size }),
    font: painted.font,
    ...(span.color === undefined ? {} : { color: resolveColor(span.color, theme) }),
    ...(span.tracking === undefined ? {} : { tracking: span.tracking }),
    ...(span.case === undefined ? {} : { case: span.case }),
    ...(span.figures === undefined ? {} : { figures: span.figures }),
    ...(span.link === undefined ? {} : { link: span.link }),
  }
}

function cased(char: string, mode: Cased, after: string | undefined): string {
  const turned =
    mode === "upper"
      ? char.toUpperCase()
      : mode === "lower"
        ? char.toLowerCase()
        : mode === "title" && (after === undefined || after === space)
          ? char.toUpperCase()
          : char
  return [...turned].length === [...char].length ? turned : char
}

function isSimpleAscii(value: string): boolean {
  for (let at = 0; at < value.length; at += 1) {
    const code = value.charCodeAt(at)
    if ((code < 0x20 || code > 0x7e) && code !== 0x0a) return false
  }
  return true
}
function styledChars(text: Text): readonly (Styled | "break")[] {
  const out: (Styled | "break")[] = []
  let run = 0
  const chars = text.chars
  const spans = text.spans
  if (isSimpleAscii(chars)) {
    for (let at = 0; at < chars.length; at += 1) {
      while (spans[run] !== undefined && at >= spans[run]!.end) run += 1
      const ch = chars[at]!
      out.push(ch === "\n" ? "break" : { char: ch, at, end: at + 1, run })
    }
    return out
  }
  for (const { segment, index: at } of graphemes(chars)) {
    while (spans[run] !== undefined && at >= spans[run]!.end) run += 1
    out.push(segment === "\n" ? "break" : { char: segment, at, end: at + segment.length, run })
  }
  return out
}

function paragraphsOf(text: Text): readonly (readonly Styled[])[] {
  const paragraphs: Styled[][] = [[]]
  for (const item of styledChars(text)) {
    if (item === "break") paragraphs.push([])
    else paragraphs[paragraphs.length - 1]!.push(item)
  }
  return paragraphs
}

const trimmedWidth = (glyphs: readonly Glyph[], from: number, to: number): number => {
  let width = 0
  let tail = 0
  for (let at = from; at < to; at += 1) {
    const glyph = glyphs[at]!
    width += glyph.width
    tail = glyph.char === space ? tail + glyph.width : 0
  }
  return width - tail - (glyphs[from]?.join ?? 0)
}

const wordStarts = (glyphs: readonly Glyph[], from: number, to: number): readonly number[] =>
  Array.from({ length: Math.max(0, to - from) }, (_, at) => from + at).filter(
    (at) => at > 0 && glyphs[at - 1]!.char === space && glyphs[at]!.char !== space,
  )

function keepLastWordCompany(spans: readonly LineSpan[], glyphs: readonly Glyph[], room: number): readonly LineSpan[] {
  const [before, last] = spans.slice(-2)
  if (before === undefined || last === undefined || before.forced) return spans
  if (wordStarts(glyphs, last.start + 1, last.end).length > 0) return spans
  const earlier = wordStarts(glyphs, before.start + 1, last.start).at(-1)
  if (earlier === undefined || trimmedWidth(glyphs, earlier, last.end) > room) return spans
  return [...spans.slice(0, -2), { ...before, end: earlier }, { ...last, start: earlier }]
}

function twoLineWidth(glyphs: readonly Glyph[]): number {
  const total = trimmedWidth(glyphs, 0, glyphs.length)
  let width = 0
  let ink = 0
  let best = Infinity
  for (const [at, glyph] of glyphs.entries()) {
    const previous = glyphs[at - 1]
    if (ink > 0 && previous !== undefined && wordBoundary(previous.char, glyph.char))
      best = Math.min(best, Math.max(ink + (previous.hyphen ?? 0), total - width - (glyph.join ?? 0)))
    width += glyph.width
    if (glyph.char !== space) ink = width
  }
  return best
}

const alignOf = (para: Para | undefined) => para?.align ?? "left"

const facesOf = new WeakMap<Text, { readonly theme: Theme; readonly found: ReadonlyMap<string, ReadonlySet<string>> }>()

export function charsByFace(text: Text, theme: Theme): ReadonlyMap<string, ReadonlySet<string>> {
  const held = facesOf.get(text)
  if (held?.theme === theme) return held.found
  const found = facesFound(text, theme)
  facesOf.set(text, { theme, found })
  return found
}

export function textLooks(text: Text, theme: Theme): readonly CasedLook[] {
  const base = baseLook(text, theme)
  return (text.spans.length === 0 ? [undefined] : text.spans).map((span) => lookOf(span, base, theme))
}

const plainChar = (char: string): boolean => char.length === 1 && char.charCodeAt(0) < 0x80

function facesFound(text: Text, theme: Theme): ReadonlyMap<string, ReadonlySet<string>> {
  const faces = textLooks(text, theme).map((look) => fontFace(look.font, look.bold, look.italic))
  const found = new Map<string, Set<string>>()
  const sets = faces.map((face) => () => {
    let chars = found.get(face)
    if (chars === undefined) found.set(face, (chars = new Set()))
    return chars
  })
  for (const item of styledChars(text)) {
    if (item === "break") continue
    const chars = (sets[item.run] ?? sets[sets.length - 1]!)()
    chars.add(plainChar(item.char) ? item.char : item.char.normalize("NFC"))
    if (text.overflow === "ellipsis") chars.add("…")
  }
  return found
}

function paragraphOf(
  shown: readonly string[],
  chars: readonly Styled[],
  looks: readonly CasedLook[],
  width: number,
): MeasureParagraph {
  const runs: (Omit<ProbedRun, "range"> & { range: { start: number; end: number } })[] = []
  const offsets: number[] = []
  let text = ""
  for (const [index, part] of shown.entries()) {
    const char = chars[index]!
    const start = text.length
    for (let offset = 0; offset < part.length; offset++) offsets.push(Math.min(char.at + offset, char.end))
    text += part
    const last = runs.at(-1)
    if (last !== undefined && char.run === chars[index - 1]?.run) last.range.end = text.length
    else {
      const { font, bold, italic, size, tracking, figures } = looks[char.run]!
      runs.push({
        font,
        bold,
        italic,
        size,
        tracking,
        ...(figures === undefined ? {} : { figures }),
        range: { start, end: text.length },
      })
    }
  }
  offsets.push(chars.at(-1)?.end ?? 0)
  return { text, runs, sourceOffsetByTextOffset: offsets, width }
}
function measureOnce(widths: FontWidths, probe: MeasureProbe | undefined, layout?: MeasureLayout): Measure {
  return (text, theme, width, fit) => {
    const words = text.wrap === "words" || fit === "two-lines"
    const base = baseLook(text, theme)
    const padding = text.padding ?? { t: 0, r: 0, b: 0, l: 0 }
    const looks = (text.spans.length === 0 ? [undefined] : text.spans).map((span) => lookOf(span, base, theme))
    const faces = looks.map((look) => widths[fontFace(look.font, look.bold, look.italic)])
    const inner =
      width === null || text.wrap === "none" ? Number.POSITIVE_INFINITY : Math.max(0, width - padding.l - padding.r)
    const lines: ResolvedLine[] = []
    const numbers = listNumbers(text.paras)
    let y = padding.t
    let widest = 0
    let paragraphStart = 0
    let wordFit: WordFit | undefined
    for (const [index, chars] of paragraphsOf(text).entries()) {
      const para = text.paras[index]
      const level = para?.list === undefined ? 0 : (para.level ?? 0)
      const step = base.size * listStep
      const indent = para?.list === undefined ? 0 : (level + 1) * step
      const room = para?.wrap === "none" ? Infinity : inner - indent
      const shown = chars.map((item, at) => cased(item.char, looks[item.run]!.case, chars[at - 1]?.char))
      const mayFit =
        fit === "two-lines" && text.paras.length === 1 && text.spans.length === 1 && para?.list === undefined
      const paragraph =
        chars.length > 0 &&
        (layout !== undefined ||
          (probe !== undefined && chars.length <= 512 && chars.at(-1)!.end - paragraphStart <= 512))
          ? paragraphOf(shown, chars, looks, room + fitSlack(words))
          : undefined
      const shaped =
        paragraph === undefined
          ? undefined
          : layout?.({
              ...paragraph,
              ...(text.language === undefined || text.language === "und" ? {} : { locale: text.language }),
              twoLines: mayFit,
              emergency: !words,
              ...(para?.wrap === "pretty" ? { pretty: true } : {}),
            })
      const glyphs: Glyph[] = []
      let previous: { readonly look: CasedLook; readonly char: string } | undefined
      for (const [at, item] of (shaped === undefined ? chars : []).entries()) {
        const look = looks[item.run]!
        const face = faces[item.run]
        const char = shown[at]!
        const sample = char.length === 1 && char.charCodeAt(0) < 128 ? char : char.normalize("NFC")
        if (char === "\u00ad") {
          const hyphen = face?.advances["‐"] ?? face?.advances["-"] ?? fallbackAdvance
          glyphs.push({
            char,
            width: 0,
            run: item.run,
            hyphen: hyphen * look.size + look.tracking,
          })
          continue
        }
        const before = previous?.look
        const kern =
          previous !== undefined &&
          before?.font === look.font &&
          before.bold === look.bold &&
          before.italic === look.italic &&
          before.size === look.size &&
          before.tracking === look.tracking &&
          before.figures === look.figures
            ? ((look.tracking === 0 ? face?.kerning : (face?.trackedKerning ?? face?.kerning))?.[
                previous.char + sample
              ] ?? 0)
            : 0
        const rawSample =
          item.char.length === 1 && item.char.charCodeAt(0) < 128 ? item.char : item.char.normalize("NFC")
        const measured =
          (look.figures === "tabular" ? face?.tabular?.[sample] : undefined) ??
          (look.figures === "tabular" && sample.length === 1 && sample >= "0" && sample <= "9"
            ? face?.advances["0"]
            : undefined) ??
          face?.advances[sample] ??
          face?.advances[rawSample]
        const advance = measured ?? (words ? estimateAdvance(char) : isCjk(char) ? 1 : fallbackAdvance)
        glyphs.push({
          char,
          width: (advance + kern) * look.size + look.tracking,
          ...(kern !== 0 ? { join: kern * look.size } : {}),
          run: item.run,
        })
        previous = { look, char: sample }
      }
      const first = index === 0
      const before = first ? 0 : (para?.spaceBefore ?? 0)
      y += before
      const lineScale = para?.lineHeight ?? base.lineHeight
      if (mayFit) {
        const split = shaped === undefined ? twoLineWidth(glyphs) : (shaped.twoLineWidth ?? Infinity)
        const look = looks[0]
        if (Number.isFinite(split) && look !== undefined)
          wordFit = { w: split + padding.l + padding.r, h: 2 * look.size * lineScale + padding.t + padding.b }
      }
      const paragraphEnd = chars.at(-1)?.end ?? paragraphStart
      const firstLine = lines.length
      const { case: _case, lineHeight: _lineHeight, styleWeight: _styleWeight, ...labelLook } = base
      const label =
        para?.list === undefined
          ? undefined
          : para.list === "bullet"
            ? bulletMarks[level % bulletMarks.length]
            : `${String(numbers[index])}.`
      const labelLayout =
        label === undefined
          ? undefined
          : layout?.({
              text: label,
              runs: [{ ...labelLook, range: { start: 0, end: label.length } }],
              sourceOffsetByTextOffset: [],
              width: Infinity,
              emergency: false,
              twoLines: false,
            })
      const labelFace = labelLayout?.lines[0]?.faces[0]?.face
      const labelGlyphs = labelLayout?.pending === true ? undefined : labelLayout?.lines[0]?.glyphs
      const greedy = (): readonly LineSpan[] => spansOf(glyphs, room, room, words)
      const spans = shaped?.lines ?? (para?.wrap === "pretty" ? keepLastWordCompany(greedy(), glyphs, room) : greedy())
      for (const [spanIndex, span] of spans.entries()) {
        const shapedLine =
          "advance" in span && paragraph !== undefined
            ? shapedRuns(paragraph, span, looks, chars, shaped?.pending !== true)
            : undefined
        const runs = shapedLine?.runs ?? []
        if (!("advance" in span)) {
          let at = span.start
          while (at < span.end) {
            const look = looks[glyphs[at]!.run]!
            let runText = glyphs[at]!.char
            at += 1
            while (at < span.end && looks[glyphs[at]!.run] === look) {
              runText += glyphs[at]!.char
              at += 1
            }
            const { case: _case, ...paint } = look
            runs.push({ ...paint, text: runText })
          }
        }
        const lineWidth =
          "advance" in span
            ? span.advance
            : trimmedWidth(glyphs, span.start, span.end) +
              (span.end < glyphs.length ? (glyphs[span.end - 1]?.hyphen ?? 0) : 0)
        widest = Math.max(widest, indent + lineWidth)
        const h = (runs.length === 0 ? base.size : Math.max(...runs.map((run) => run.size))) * lineScale
        const boxes = shapedLine?.boxes ?? []
        const baseline =
          shaped?.pending !== true && boxes.length > 0 && boxes.every((box) => box !== undefined)
            ? lineBaseline(boxes, h)
            : undefined
        const start =
          ("advance" in span ? paragraph?.sourceOffsetByTextOffset[span.start] : chars[span.start]?.at) ?? paragraphEnd
        const end =
          ("advance" in span ? paragraph?.sourceOffsetByTextOffset[span.end] : chars[span.end]?.at) ?? paragraphEnd
        lines.push({
          start,
          end,
          x: padding.l + indent,
          y,
          w: 0,
          h,
          ...(baseline === undefined ? {} : { baseline }),
          ink: lineWidth,
          align: alignOf(para),
          runs,
          ...(shaped === undefined
            ? {}
            : { direction: shaped.direction, ...(shaped.locale === undefined ? {} : { locale: shaped.locale }) }),
          ...(shaped?.pending || (shaped === undefined && layout !== undefined && chars.length > 0)
            ? { pending: true }
            : {}),
          ...(spanIndex === 0 &&
          label !== undefined &&
          layout !== undefined &&
          (labelLayout === undefined || labelLayout.pending)
            ? { pending: true }
            : {}),
          ...(spanIndex === 0 && label !== undefined
            ? {
                label: {
                  x: padding.l + level * step,
                  run: {
                    ...labelLook,
                    text: label,
                    ...(labelFace === undefined ? {} : { face: labelFace }),
                    ...(labelFace === undefined || labelGlyphs === undefined ? {} : { glyphs: labelGlyphs }),
                  },
                },
              }
            : {}),
        })
        y += h
      }
      const missing = (para?.minLines ?? 0) - (lines.length - firstLine)
      if (missing > 0) y += missing * (lines.at(-1)?.h ?? base.size * lineScale)
      if (paragraph !== undefined) probe?.({ ...paragraph, lines: lines.slice(firstLine) })
      y += index === text.paras.length - 1 ? 0 : (para?.spaceAfter ?? 0)
      paragraphStart = paragraphEnd + 1
    }
    const outer = width ?? widest + padding.l + padding.r
    return {
      w: outer,
      h: y + padding.b,
      ...(wordFit === undefined ? {} : { wordFit }),
      lines: lines.map((line) => ({ ...line, w: Math.max(0, outer - padding.r - line.x) })),
    }
  }
}

export function measureWith(widths: FontWidths, probe?: MeasureProbe): Measure {
  return cachedMeasure(measureOnce(widths, probe))
}

export function measureWithLayout(layout: MeasureLayout): Measure {
  return cachedMeasure(measureOnce({}, undefined, layout))
}

function cachedMeasure(measure: Measure): Measure {
  const known = new WeakMap<Text, WeakMap<Theme, Map<Px | null, Measured>>>()
  return (text, theme, width, fit) => {
    if (fit !== undefined) return measure(text, theme, width, fit)
    let themes = known.get(text)
    if (themes === undefined) known.set(text, (themes = new WeakMap()))
    let widthsOf = themes.get(theme)
    if (widthsOf === undefined) themes.set(theme, (widthsOf = new Map()))
    let measured = widthsOf.get(width)
    if (measured === undefined) {
      measured = measure(text, theme, width)
      if (!measured.lines.some((line) => line.pending)) widthsOf.set(width, measured)
    }
    return measured
  }
}
