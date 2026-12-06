import type * as doom from "@airdesign/doom"
import { type Content, num } from "./content.js"
import { type EmbeddedFont, type FontBook, faceKey } from "./fonts.js"
import { textString } from "./objects.js"

type Glyph = NonNullable<doom.ResolvedRun["glyphs"]>[number]

type Run = doom.ResolvedRun
type Line = doom.ResolvedLine

export class TextNotShaped extends Error {
  override readonly name = "TextNotShaped"
}

type Painted = {
  readonly run: Run
  readonly face: doom.ResolvedFace
  readonly glyphs: readonly Glyph[]
  readonly left: number
  readonly baseline: number
  readonly line: Line
}

export type RunBox = {
  readonly target: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

const blank = (text: string) => /^\s*$/u.test(text)

function inkLeft(line: Line): number {
  if (line.align === "center") return line.x + (line.w - line.ink) / 2
  if (line.align === "right") return line.x + line.w - line.ink
  return line.x
}

function paintedRuns(node: doom.Resolved): readonly Painted[] {
  const painted: Painted[] = []
  for (const line of node.text?.lines ?? []) {
    const runs = line.runs.filter((run) => !(blank(run.display ?? run.text) && run.glyphs === undefined))
    const label = line.label === undefined || blank(line.label.run.text) ? undefined : line.label
    if (runs.length === 0 && label === undefined) continue
    const { baseline } = line
    const unshaped = [...runs, ...(label === undefined ? [] : [label.run])].find(
      (run) => run.glyphs === undefined || run.face === undefined,
    )
    if (line.pending === true || baseline === undefined || unshaped !== undefined)
      throw new TextNotShaped(
        `The text "${(unshaped ?? runs[0] ?? label?.run)?.text ?? ""}" in layer ${node.id} is still waiting for its font`,
      )
    const left = inkLeft(line)
    for (const run of runs) painted.push({ run, face: run.face!, glyphs: run.glyphs!, left, baseline, line })
    if (label !== undefined)
      painted.push({ run: label.run, face: label.run.face!, glyphs: label.run.glyphs!, left: label.x, baseline, line })
  }
  return painted
}

type Cluster = { readonly glyphs: readonly Glyph[]; readonly text: string }

function clustersOf(run: Run): readonly Cluster[] {
  const shown = run.display ?? run.text
  const glyphs = run.glyphs ?? []
  const starts = [...new Set(glyphs.map(({ cluster }) => cluster))].sort((a, b) => a - b)
  const ends = new Map(starts.map((start, at) => [start, starts[at + 1] ?? shown.length]))
  const clusters: { glyphs: Glyph[]; text: string; at: number }[] = []
  for (const glyph of glyphs) {
    const last = clusters.at(-1)
    if (last?.at === glyph.cluster) last.glyphs.push(glyph)
    else
      clusters.push({ glyphs: [glyph], text: shown.slice(glyph.cluster, ends.get(glyph.cluster)), at: glyph.cluster })
  }
  return clusters
}

function reversedRuns(clusters: readonly Cluster[]): readonly { reversed: boolean; clusters: Cluster[] }[] {
  const start = (cluster: Cluster) => cluster.glyphs[0]!.cluster
  const runs: { reversed: boolean; clusters: Cluster[] }[] = []
  for (const cluster of clusters) {
    const last = runs.at(-1)
    const previous = last?.clusters.at(-1)
    const reversed = previous !== undefined && start(cluster) < start(previous)
    if (last !== undefined && (last.clusters.length === 1 || last.reversed === reversed)) {
      last.reversed = reversed
      last.clusters.push(cluster)
    } else runs.push({ reversed: false, clusters: [cluster] })
  }
  return runs
}

export function collectText(book: FontBook, nodes: readonly doom.Resolved[]): void {
  for (const node of nodes) {
    for (const { run, face } of paintedRuns(node))
      for (const cluster of clustersOf(run))
        cluster.glyphs.forEach((glyph, at) => book.use(face, glyph.id, at === 0 ? cluster.text : undefined))
    collectText(book, node.children)
  }
}

const hex4 = (value: number) => value.toString(16).padStart(4, "0")

function glyphOps(font: EmbeddedFont, { run, left, baseline, line }: Painted): string {
  const size = run.size
  const ops: string[] = []
  let shown: string[] = []
  let pen: { x: number; rise: number } | undefined
  const flush = () => {
    if (shown.length > 0) ops.push(`[${shown.join(" ")}] TJ`)
    shown = []
  }
  const mark = (op: string) => {
    flush()
    ops.push(op)
  }
  const paint = (glyph: Glyph) => {
    const x = left + glyph.x + glyph.dx
    if (pen === undefined) {
      mark(`${num(size)} 0 0 ${num(-size)} ${num(x)} ${num(line.y + baseline)} Tm`)
      pen = { x, rise: 0 }
    }
    if (glyph.dy !== pen.rise) {
      mark(`${num(glyph.dy / size)} Ts`)
      pen.rise = glyph.dy
    }
    const gap = num(((pen.x - x) * 1000) / size)
    if (gap !== "0") shown.push(gap)
    const cid = font.cid(glyph.id)
    shown.push(`<${hex4(cid)}>`)
    pen.x = x + (font.width(cid) * size) / 1000
  }
  for (const { reversed, clusters } of reversedRuns(clustersOf(run))) {
    if (reversed) mark("/ReversedChars BMC")
    for (const { glyphs, text } of clusters) {
      const exact = glyphs.length === 1 && font.text(glyphs[0]!.id) === text
      if (!exact) mark(`/Span << /ActualText ${textString(text)} >> BDC`)
      glyphs.forEach(paint)
      if (!exact) mark("EMC")
    }
    if (reversed) mark("EMC")
  }
  if (pen !== undefined && pen.rise !== 0) mark("0 Ts")
  flush()
  return ops.join("\n")
}

function decorations(font: EmbeddedFont, { run, glyphs, left, baseline, line }: Painted): string[] {
  const underline = run.underline || run.link !== undefined
  if ((!underline && !run.strike) || glyphs.length === 0) return []
  const start = Math.min(...glyphs.map(({ x }) => x))
  const end = Math.max(...glyphs.map(({ x, advance }) => x + advance))
  const scale = run.size / font.metrics.unitsPerEm
  const bar = ({ position, thickness }: { readonly position: number; readonly thickness: number }) =>
    `${num(left + start)} ${num(line.y + baseline - position * scale)} ${num(end - start)} ${num(Math.max(1, thickness * scale))} re f`
  return [...(underline ? [bar(font.metrics.underline)] : []), ...(run.strike ? [bar(font.metrics.strike)] : [])]
}

export function paintText(content: Content, node: doom.Resolved, fonts: ReadonlyMap<string, EmbeddedFont>): void {
  const painted = paintedRuns(node)
  if (painted.length === 0) return
  content.saved(() => {
    if (node.text?.overflow === "clip") content.op(`0 0 ${num(node.box.w)} ${num(node.box.h)} re W n`)
    for (const each of painted) {
      const font = fonts.get(faceKey(each.face))!
      const resource = content.resources.font(font.ref)
      content.fillColor(each.run.color)
      content.op(`BT\n${resource} 1 Tf\n${glyphOps(font, each)}\nET`)
      for (const bar of decorations(font, each)) content.op(bar)
    }
  })
}

export function runLinks(node: doom.Resolved): readonly RunBox[] {
  return (node.text?.lines ?? []).flatMap((line) => {
    const left = inkLeft(line)
    return line.runs.flatMap(({ link, glyphs }) => {
      if (link === undefined || glyphs === undefined || glyphs.length === 0) return []
      const start = Math.min(...glyphs.map(({ x }) => x))
      const end = Math.max(...glyphs.map(({ x, advance }) => x + advance))
      return [{ target: link, x: left + start, y: line.y, w: end - start, h: line.h }]
    })
  })
}
