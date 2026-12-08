import type { InlineBox } from "./line-baseline.js"
import type { ResolvedFace, ResolvedGlyph, ResolvedRun } from "../model/resolved.js"

export type ProbedRun = Pick<ResolvedRun, "font" | "bold" | "italic" | "size" | "tracking" | "figures"> & {
  readonly range: { readonly start: number; readonly end: number }
}

export type MeasureParagraph = {
  readonly locale?: string
  readonly text: string
  readonly runs: readonly ProbedRun[]
  readonly sourceOffsetByTextOffset: readonly number[]
  readonly width: number
}

export type ShapedParagraph = {
  readonly locale?: string
  readonly direction: "ltr" | "rtl"
  readonly pending?: true
  readonly twoLineWidth?: number
  readonly lines: readonly {
    readonly start: number
    readonly end: number
    readonly advance: number
    readonly faces: readonly {
      readonly start: number
      readonly end: number
      readonly face: ResolvedFace
      readonly metrics?: Omit<InlineBox, "size">
    }[]
    readonly glyphs?: readonly ResolvedGlyph[]
    readonly display?: string
  }[]
}

type Look = Omit<ResolvedRun, "text">
export type Cased = "upper" | "lower" | "title" | null

export type CasedLook = Look & { readonly case: Cased }
export type Styled = { readonly char: string; readonly at: number; readonly end: number; readonly run: number }

export function shapedRuns(
  paragraph: MeasureParagraph,
  line: ShapedParagraph["lines"][number],
  looks: readonly CasedLook[],
  chars: readonly Styled[],
  settled: boolean,
): { readonly runs: ResolvedRun[]; readonly boxes: readonly (InlineBox | undefined)[] } {
  const runs: ResolvedRun[] = []
  const boxes: (InlineBox | undefined)[] = []
  let metrics: Omit<InlineBox, "size"> | undefined
  let style = 0
  let face = 0
  let lookAt = 0
  for (let start = line.start; start < line.end;) {
    while (paragraph.runs[style]!.range.end <= start) style++
    while (line.faces[face] !== undefined && line.faces[face]!.end <= start) face++
    const used = line.faces[face]
    const end = Math.min(line.end, paragraph.runs[style]!.range.end, used?.end ?? line.end)
    const source = paragraph.sourceOffsetByTextOffset[start]!
    while (chars[lookAt]!.end <= source) lookAt++
    const { case: _case, ...paint } = looks[chars[lookAt]!.run]!
    const text = paragraph.text.slice(start, end)
    const display = line.display?.slice(start - line.start, end - line.start)
    const assigned = used?.face ?? runs.at(-1)?.face
    metrics = used === undefined ? metrics : used.metrics
    const glyphs =
      settled && line.glyphs !== undefined && assigned !== undefined ? glyphsWithin(line.glyphs, start, end) : undefined
    runs.push({
      ...paint,
      text,
      ...(assigned === undefined ? {} : { face: assigned }),
      ...(display === undefined ? {} : { display: display + text.slice(display.length) }),
      ...(glyphs === undefined ? {} : { glyphs }),
    })
    boxes.push(metrics === undefined ? undefined : { ...metrics, size: paint.size })
    start = end
  }
  return { runs, boxes }
}

function glyphsWithin(glyphs: readonly ResolvedGlyph[], start: number, end: number): readonly ResolvedGlyph[] {
  const found: ResolvedGlyph[] = []
  for (const glyph of glyphs)
    if (glyph.cluster >= start && glyph.cluster < end)
      found.push({
        id: glyph.id,
        cluster: glyph.cluster - start,
        x: glyph.x,
        advance: glyph.advance,
        dx: glyph.dx,
        dy: glyph.dy,
      })
  return found
}
