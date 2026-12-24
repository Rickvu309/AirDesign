import { arrowLabelClearance } from "../layout/index.js"
import { splitsWord } from "../layout/index.js"
import { loneWordExtra } from "./lone-words.js"
import { type SmallText, smallText } from "./small-text.js"
import { charsByFace } from "../layout/index.js"
import { deckOf } from "../model/index.js"
import type { Doom, Write, WriteKey } from "../model/index.js"
import { cellOf, themeGroupOf } from "../model/index.js"
import { descendantsOf, propOf, slideOf, slidesOf } from "../model/index.js"
import type { Rect } from "../model/index.js"
import { readNodeId, type NodeId } from "../model/index.js"
import { type Backing, type Contrast, lowContrast, slideBase } from "./layout-contrast.js"
import { barCrosses, routeCrosses, strokeCrosses, strokeRoute } from "../layout/index.js"
import { type LabelCover, labelCovers } from "./layout-label-covers.js"
import { connectorStroke, lineLabel, type LayoutStroke, type LineLabel } from "./layout-line-placement.js"
import { mapRect, type Spin, turn } from "./layout-spins.js"
import type { ShapeRules } from "./slide-shape.js"
import { type SafeArea, type SafeInsets, safeAreas, type Drawn } from "./safe-areas.js"
import { filled, inkOf, painted, paintedArea } from "./layout-paint.js"
import { judgeKids, type Placed } from "./layout-overlaps.js"
import { apartFrom, bottom, clipped, contains, crossing, expanded, right, union } from "./layout-rects.js"
import { spend, type Tally, wasStopped } from "../layout/index.js"
import type { Measure } from "../layout/index.js"
import { boxAroundWords, textArea } from "../layout/index.js"
import { resolveSlide, slideBackground } from "../layout/index.js"
import type { Rgb } from "../model/index.js"
import type { Resolved, ResolvedLine } from "../model/index.js"
import type { Text } from "../model/index.js"
import { paragraphCuts } from "../layout/index.js"
import type { Theme } from "../model/index.js"

export type LayoutProblem = { readonly node: NodeId } & (
  | {
      readonly code: "overflow"
      readonly need: number
      readonly room: number
      readonly ellipsis?: "w" | "h"
      readonly side?: "w"
      readonly lines?: number
    }
  | { readonly code: "overlap"; readonly with: NodeId; readonly area: Rect }
  | { readonly code: "line-crosses-text"; readonly with: NodeId; readonly part?: "bar" }
  | { readonly code: "rule-crosses-text"; readonly with: NodeId }
  | { readonly code: "off-slide"; readonly past: number; readonly whole: boolean }
  | Omit<SafeArea, "node">
  | Omit<SmallText, "node">
  | { readonly code: "lone-word"; readonly extra: number }
  | { readonly code: "broken-word"; readonly word: string }
  | { readonly code: "low-contrast"; readonly ratio: number; readonly min: number }
)

export type ProblemRules = {
  readonly onHeight: number
  readonly readable: number
  readonly contrast?: Contrast
  readonly thinRule?: number
  readonly imageScale?: number
  readonly shape?: ShapeRules
  readonly loneWordScale?: number
  readonly crossingScale?: number
  readonly safe?: SafeInsets
}

const spill = 1
const pastEdge = 1
const barLabelClearance = 4

type Slide = {
  readonly doom: Doom
  readonly theme: Theme
  readonly measure: Measure
  readonly rules: ProblemRules
  readonly size: { readonly w: number; readonly h: number }
  readonly found: LayoutProblem[]
  readonly missing: MissingGlyphs
  readonly base: Rgb | null
  readonly backings: Backing[]
  readonly letters: { readonly id: NodeId; readonly inks: readonly Rect[]; readonly label: LineLabel | null }[]
  readonly strokes: LayoutStroke[]
  readonly areas: Map<string, Rect>
  readonly covers: LabelCover[]
  readonly drawn: Map<string, Drawn>
  readonly tally: Tally
  readonly everyPair: boolean
  readonly fits: boolean
}

const leastCrossing = ({ crossingScale = 1 }: ProblemRules) => crossing * crossingScale

const onSlide = (slide: Slide, size: number) => (size * slide.size.h) / slide.rules.onHeight

const written = (line: ResolvedLine) => line.runs.some((run) => run.text.trim() !== "")

const wordless = (node: Resolved): boolean => node.text === null || !node.text.lines.some(written)

function place(slide: Slide, node: Resolved, x: number, y: number, ancestors: readonly Spin[], faded = 1): Placed {
  const lineCount = node.text?.lines.length ?? 0
  spend(slide.tally, 10 + (lineCount === 0 ? 0 : 4 * (lineCount + 1) * slide.backings.length))
  const box = { x: x + node.box.x, y: y + node.box.y, w: node.box.w, h: node.box.h }
  const chain = [...ancestors, { rotation: node.box.rotation, cx: box.x + box.w / 2, cy: box.y + box.h / 2 }]
  const alpha = faded * node.opacity
  const shown = alpha > 0
  if (shown && filled(node) && !node.mask) {
    const upright = chain.every((spin) => spin.rotation % 90 === 0)
    const exact = upright && (node.geometry === null || node.geometry.kind === "rect")
    slide.backings.push({ id: node.id, area: mapRect(chain, box), exact, paints: node.fills, alpha })
  }
  const below = slide.backings.length
  const plate = lineLabel(node, box, chain)
  slide.areas.set(node.id, plate?.box ?? mapRect(chain, box))
  const over = node.geometry?.kind === "line" ? node.geometry.over : undefined
  const labelled = readNodeId(node.id)
  if (shown && over !== undefined && labelled !== undefined) slide.covers.push({ line: labelled, over })
  const origin = node.box.fit?.origin
  const laid = node.children.map((kid) =>
    place(slide, kid, box.x - (origin?.x ?? 0), box.y - (origin?.y ?? 0), chain, alpha),
  )
  if (!slide.fits) judgeKids(slide.found, laid, slide.tally, slide.everyPair, leastCrossing(slide.rules))
  const measured = node.text !== null && !unread(slide, node.id)
  const lines = node.text === null || !measured ? [] : node.text.lines.filter(written)
  const inked = lines.map((line) => ({ ink: mapRect(chain, inkOf(line, box.x, box.y)), runs: line.runs }))
  const ownInk = inked.map((line) => line.ink)
  const id = readNodeId(node.id)
  if (shown && id !== undefined) {
    if (ownInk.length > 0) slide.letters.push({ id, inks: ownInk, label: plate })
    if (slide.rules.contrast !== undefined && inked.length > 0 && !slide.fits) {
      const { contrast } = slide.rules
      const large = onSlide(slide, contrast.large.size)
      const low = lowContrast(contrast, large, slide.base, slide.backings.slice(0, below), node.id, inked, alpha)
      if (low !== null) slide.found.push({ code: "low-contrast", node: id, ...low })
    }
    const stroke = connectorStroke(slide.doom, id, node, box, chain, slide.backings.length)
    if (stroke !== null) slide.strokes.push(stroke)
    placeRule(slide, id, node, box, chain)
  }
  const inks = [...ownInk, ...laid.flatMap((kid) => kid.inks)]
  spend(slide.tally, inks.length + laid.length)
  const frame = mapRect(chain, box)
  const line = node.geometry?.kind === "line"
  const content = line
    ? null
    : painted(node)
      ? union(paintedArea(node, box).map((area) => mapRect(chain, area)))
      : union(laid.flatMap((kid) => (kid.content === null ? kid.inks : [kid.content])))
  const bounds = node.clip ? frame : (union([frame, ...inks, ...laid.map((kid) => kid.bounds)]) ?? frame)
  if (slide.rules.safe !== undefined && shown) {
    const kids = node.children.flatMap((kid) => slide.drawn.get(kid.id) ?? [])
    const paint = line ? [frame] : painted(node) ? paintedArea(node, box).map((area) => mapRect(chain, area)) : []
    const { clip, mask } = node
    slide.drawn.set(node.id, { id: node.id, frame, words: ownInk, painted: paint, clip, mask, kids })
  }
  judgeOwn(slide, node, box, measured)
  judgeHeld(slide, node, box, laid)
  return { node, box, inks, content, bounds }
}

function judgeHeld(slide: Slide, node: Resolved, box: Rect, laid: readonly Placed[]): void {
  const id = readNodeId(node.id)
  const worded = laid.filter((kid) => kid.inks.length > 0).map((kid) => kid.box)
  const layout = id === undefined ? undefined : propOf(slide.doom.nodes.get(id), "layout")
  if (id === undefined || worded.length === 0 || layout === undefined || layout.mode === "none") return
  const lane = layout.mode === "graph" ? { [layout.direction === "right" ? "t" : "l"]: 0 } : {}
  const { t, r, b, l } = { ...layout.padding, ...lane }
  const inner = { x: box.x + l, y: box.y + t, w: box.w - l - r, h: box.h - t - b }
  const held = union([inner, ...worded]) ?? inner
  const tall = { need: Math.ceil(held.h + t + b), room: Math.round(box.h) }
  const wide = { need: Math.ceil(held.w + l + r), room: Math.round(box.w) }
  if (tall.need > tall.room + spill) slide.found.push({ code: "overflow", node: id, ...tall })
  if (wide.need > wide.room + spill) slide.found.push({ code: "overflow", node: id, ...wide, side: "w" })
}

function placeRule(slide: Slide, id: NodeId, node: Resolved, box: Rect, chain: readonly Spin[]): void {
  const { thinRule } = slide.rules
  if (thinRule === undefined || !filled(node) || node.mask || node.children.length > 0 || !wordless(node)) return
  if (node.geometry !== null && node.geometry.kind !== "rect") return
  const across = box.w >= box.h
  const weight = across ? box.h : box.w
  if (weight <= 0 || weight >= onSlide(slide, thinRule)) return
  const ends = across
    ? [
        { x: box.x, y: box.y + weight / 2 },
        { x: right(box), y: box.y + weight / 2 },
      ]
    : [
        { x: box.x + weight / 2, y: box.y },
        { x: box.x + weight / 2, y: bottom(box) },
      ]
  const points = ends.map((end) => chain.reduceRight((at, spin) => turn(at.x, at.y, spin), end))
  const route = strokeRoute(points, weight / 2, [])
  slide.strokes.push({ id, code: "rule-crosses-text", route, attached: new Set(), under: slide.backings.length })
}

const opaque = (backing: Backing) =>
  backing.exact && backing.alpha >= 1 && backing.paints.some((paint) => paint.kind === "solid" && paint.opacity >= 1)

function judgeStrokes(slide: Slide): void {
  const reaches = slide.letters.map(({ inks, label }) =>
    union(label === null ? inks : [...inks, expanded(label.box, barLabelClearance)]),
  )
  for (const { id: line, code, route, heads = [], attached, under } of slide.strokes) {
    const reach = union([...(route === null ? [] : [route.box]), ...heads.map((head) => head.box)])
    const crosses = code === "rule-crosses-text" ? routeCrosses : strokeCrosses
    spend(slide.tally, slide.backings.length + slide.letters.length)
    const over = slide.backings.slice(under).filter(opaque)
    const seen = (area: Rect) => {
      spend(slide.tally, 2 * over.length)
      return !over.some((cover) => contains(cover.area, area))
    }
    const headCrosses = (ink: Rect) =>
      heads.some((head) => {
        const area = clipped(ink, head.box)
        return area.w > 0 && area.h > 0 && head.overlaps(ink) && seen(area)
      })
    for (const [at, { id: text, inks, label }] of slide.letters.entries()) {
      if (!slide.everyPair && line !== text && apartFrom(reach, reaches[at] ?? null)) continue
      spend(slide.tally, 8 * inks.length * (1 + heads.length))
      const shaft = line !== text && !attached.has(text)
      const ownHead = line === text && label !== null && headCrosses(expanded(label.box, arrowLabelClearance))
      if (
        ownHead ||
        inks.some(
          (ink) =>
            (shaft &&
              route !== null &&
              crosses(route, ink, leastCrossing(slide.rules)) &&
              seen(clipped(ink, route.box))) ||
            headCrosses(ink),
        )
      ) {
        slide.found.push({ code, node: text, with: line })
      } else if (code === "line-crosses-text" && route !== null && label?.axis !== undefined && !attached.has(text)) {
        const room = expanded(label.box, barLabelClearance)
        if (barCrosses(route, room, label.axis) && seen(clipped(room, route.box)))
          slide.found.push({ code, node: text, with: line, part: "bar" })
      }
    }
  }
}

export type MissingGlyphs = ReadonlyMap<string, ReadonlySet<string>>

export function missingGlyphsIn(doom: Doom, id: NodeId, missing: MissingGlyphs): readonly string[] {
  const text = propOf(doom.nodes.get(id), "text")
  if (missing.size === 0 || text === undefined) return []
  const chars = new Set<string>()
  for (const [face, letters] of charsByFace(text, deckOf(doom).theme)) {
    const absent = missing.get(face)
    for (const letter of letters) if (absent?.has(letter)) chars.add(letter)
  }
  return [...chars]
}

const unread = (slide: Slide, id: string) => missingGlyphsIn(slide.doom, id as NodeId, slide.missing).length > 0

function judgeLoneWords(slide: Slide, id: NodeId, text: Text, lines: readonly ResolvedLine[], width: number): void {
  const extra = loneWordExtra(slide.measure, slide.theme, text, lines, width, slide.rules.loneWordScale)
  if (extra !== undefined) slide.found.push({ code: "lone-word", node: id, extra })
}

function judgeBrokenWord(slide: Slide, id: NodeId, { chars }: Text, lines: readonly ResolvedLine[]): void {
  const split = lines.find((line, index) => index > 0 && splitsWord(chars, line.start))
  if (split === undefined) return
  const from = Math.max(chars.lastIndexOf(" ", split.start), chars.lastIndexOf("\n", split.start)) + 1
  const ends = [" ", "\n"].map((each) => chars.indexOf(each, split.start)).filter((at) => at >= 0)
  slide.found.push({ code: "broken-word", node: id, word: chars.slice(from, Math.min(chars.length, ...ends)) })
}

function judgeOwn(slide: Slide, node: Resolved, box: Rect, measured: boolean): void {
  const stored = slide.doom.nodes.get(node.id as NodeId)
  const text = stored === undefined ? undefined : propOf(stored, "text")
  if (stored === undefined || text === undefined || node.text === null) return
  spend(slide.tally, 3_000 + 4 * text.chars.length + 40 * node.text.lines.length)
  const geometry = propOf(stored, "geometry")
  if (measured && geometry?.kind !== "line") {
    const area = textArea(geometry, box.w, box.h)
    if (text.overflow === "ellipsis") {
      if (node.text.sourceLines !== undefined) {
        const excess = Math.max(0, ...node.text.sourceLines.map((line) => line.ink - line.w))
        const need = Math.ceil(excess > 0 ? area.w + excess : slide.measure(text, slide.theme, area.w).h)
        const room = Math.round(excess > 0 ? area.w : area.h)
        slide.found.push({ code: "overflow", node: stored.id, need, room, ellipsis: excess > 0 ? "w" : "h" })
      }
    } else {
      const words = (width: number | null) => slide.measure(text, slide.theme, width)
      const need = Math.ceil(boxAroundWords(geometry, box.w, null, words).h)
      const room = Math.round(box.h)
      const { lines } = node.text
      const cuts = paragraphCuts(text, lines)
      const past = [...cuts].reduce((sum, at) => sum + lines[at]!.h, 0)
      if (need > room + spill) slide.found.push({ code: "overflow", node: stored.id, need, room })
      else if (past > 0)
        slide.found.push({
          code: "overflow",
          node: stored.id,
          need,
          room: Math.round(need - past),
          lines: lines.length - cuts.size,
        })
    }
  }
  if (measured && node.text.sourceLines === undefined) {
    judgeLoneWords(slide, stored.id, text, node.text.lines, textArea(geometry, box.w, box.h).w)
    judgeBrokenWord(slide, stored.id, text, node.text.lines)
  }
  const width = measured ? textArea(geometry, box.w, box.h).w : null
  const small = smallText(slide, stored.id, text, node.text.lines, {
    min: Math.round(onSlide(slide, slide.rules.readable)),
    room: width === null ? null : { width, reach: width + slide.size.w - right(box) },
  })
  if (small !== undefined) slide.found.push(small)
}

function coversSlide(slide: Slide, top: Placed): boolean {
  const { box, node } = top
  return (
    node.children.length === 0 &&
    (node.geometry === null || node.geometry.kind === "rect") &&
    node.fills.some((paint) => paint.opacity > 0) &&
    node.opacity > 0 &&
    wordless(node) &&
    node.box.rotation % 360 === 0 &&
    contains(box, { x: 0, y: 0, w: slide.size.w, h: slide.size.h })
  )
}

function judgeEdges(slide: Slide, top: Placed): void {
  const { bounds } = top
  const { w, h } = slide.size
  const past = Math.round(Math.max(0, -bounds.x, -bounds.y, right(bounds) - w, bottom(bounds) - h))
  if (past <= pastEdge) return
  if (coversSlide(slide, top)) return
  const whole = bounds.x >= w || bounds.y >= h || right(bounds) <= 0 || bottom(bounds) <= 0
  slide.found.push({ code: "off-slide", node: top.node.id as NodeId, past, whole })
}

type LayoutCheck = { readonly limit?: number; readonly everyPair?: boolean; readonly fits?: boolean }
export type LayoutChecked = { readonly problems: readonly LayoutProblem[] | "stopped"; readonly work: number }

export function slideLayoutChecked(
  doom: Doom,
  id: NodeId,
  layers: readonly Resolved[],
  measure: Measure,
  rules: ProblemRules,
  missing: MissingGlyphs = new Map(),
  { limit = Number.POSITIVE_INFINITY, everyPair = false, fits = false }: LayoutCheck = {},
): LayoutChecked {
  const { theme, size } = deckOf(doom)
  const found: LayoutProblem[] = []
  const tally: Tally = { work: 0, limit }
  const slide: Slide = {
    doom,
    theme,
    measure,
    rules,
    size,
    found,
    missing,
    base: slideBase(slideBackground(doom, id)),
    backings: [],
    letters: [],
    strokes: [],
    areas: new Map(),
    covers: [],
    drawn: new Map(),
    tally,
    everyPair,
    fits,
  }
  try {
    const tops = layers.map((node) => place(slide, node, 0, 0, []))
    if (!fits) {
      judgeKids(found, tops, tally, everyPair, leastCrossing(rules))
      spend(tally, slide.covers.length + found.length)
      found.push(...labelCovers(slide.covers, slide.areas, found, everyPair))
      judgeStrokes(slide)
      for (const top of tops) judgeEdges(slide, top)
      if (rules.safe !== undefined) {
        const drawn = layers.flatMap(({ id }) => slide.drawn.get(id) ?? [])
        found.push(...safeAreas(drawn, size, rules.safe))
      }
    }
  } catch (error) {
    if (wasStopped(error)) return { problems: "stopped", work: tally.work }
    throw error
  }
  return { problems: found, work: tally.work }
}

export function slideLayoutProblems(
  doom: Doom,
  id: NodeId,
  layers: readonly Resolved[],
  measure: Measure,
  rules: ProblemRules,
  missing: MissingGlyphs = new Map(),
): readonly LayoutProblem[] {
  const { problems } = slideLayoutChecked(doom, id, layers, measure, rules, missing)
  return problems === "stopped" ? [] : problems
}

export function layoutProblems(
  doom: Doom,
  slides: readonly NodeId[],
  measure: Measure,
  rules: ProblemRules,
  missing: MissingGlyphs = new Map(),
): readonly LayoutProblem[] {
  return slides.flatMap((id) =>
    doom.nodes.get(id)?.type !== "slide"
      ? []
      : slideLayoutProblems(doom, id, resolveSlide(doom, id, measure), measure, rules, missing),
  )
}

export function unmeasuredTexts(doom: Doom, slides: readonly NodeId[], missing: MissingGlyphs): readonly NodeId[] {
  if (missing.size === 0) return []
  return slides.flatMap((slide) =>
    descendantsOf(doom, slide).flatMap((node) => (missingGlyphsIn(doom, node.id, missing).length > 0 ? [node.id] : [])),
  )
}

function laysOut(prop: WriteKey): boolean {
  const cell = cellOf(prop)
  if (cell.kind === "theme") return ["fonts", "textStyles"].includes(themeGroupOf(cell.key))
  return prop === "theme" || prop === "size"
}

export function touchedSlides(
  before: Doom,
  after: Doom,
  writes: readonly Pick<Write, "node" | "prop">[],
): readonly NodeId[] {
  const decked = (write: Pick<Write, "node" | "prop">) => after.nodes.get(write.node)?.type === "deck"
  if (writes.some((write) => decked(write) && laysOut(write.prop))) return slidesOf(after).map((slide) => slide.id)
  const slides = new Set<NodeId>()
  for (const write of writes) {
    if (decked(write)) continue
    const slide = slideOf(after, write.node) ?? slideOf(before, write.node)
    if (slide !== undefined && after.nodes.get(slide)?.type === "slide") slides.add(slide)
  }
  return [...slides]
}
