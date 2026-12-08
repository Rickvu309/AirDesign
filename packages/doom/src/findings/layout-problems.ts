import { arrowLabelClearance } from "../layout/layout-arrowheads.js"
import { splitsWord } from "../layout/line-breaks.js"
import { loneWordExtra } from "./lone-words.js"
import { charsByFace } from "../layout/measure.js"
import { deckOf } from "../model/deck-of.js"
import type { Doom, Write } from "../model/doom.js"
import { descendantsOf, propOf, slideOf, slidesOf } from "../model/doom-walk.js"
import type { Rect } from "../model/geometry.js"
import { readNodeId, type NodeId } from "../model/ids.js"
import { type Backing, type Contrast, lowContrast, slideBase } from "./layout-contrast.js"
import { barCrosses, routeCrosses, strokeCrosses, strokeRoute } from "../layout/layout-line-crossing.js"
import { type LabelCover, labelCovers } from "./layout-label-covers.js"
import { connectorStroke, lineLabel, type LayoutStroke, type LineLabel } from "./layout-line-placement.js"
import { mapRect, type Spin, turn } from "./layout-spins.js"
import type { Measure } from "../layout/measure.js"
import { boxAroundWords, textArea } from "../layout/preset-geometry.js"
import { resolveSlide, slideBackground } from "../layout/resolve-slide.js"
import type { Rgb } from "../model/color.js"
import type { Resolved, ResolvedLine } from "../model/resolved.js"
import type { Text } from "../model/text.js"
import { paragraphCuts } from "../layout/text-ellipsis.js"
import type { Theme } from "../model/theme.js"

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
  | { readonly code: "small-text"; readonly size: number; readonly min: number }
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
}

const spill = 1
const pastEdge = 1
const crossing = 3
const barLabelClearance = 4

type Placed = {
  readonly node: Resolved
  readonly box: Rect
  readonly inks: readonly Rect[]
  readonly content: Rect | null
  readonly bounds: Rect
}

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
}

const onSlide = (slide: Slide, size: number) => (size * slide.size.h) / slide.rules.onHeight

const right = (rect: Rect) => rect.x + rect.w
const bottom = (rect: Rect) => rect.y + rect.h

function union(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null
  const x = Math.min(...rects.map((rect) => rect.x))
  const y = Math.min(...rects.map((rect) => rect.y))
  return { x, y, w: Math.max(...rects.map(right)) - x, h: Math.max(...rects.map(bottom)) - y }
}

function clipped(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  return { x, y, w: Math.min(right(a), right(b)) - x, h: Math.min(bottom(a), bottom(b)) - y }
}

const expanded = ({ x, y, w, h }: Rect, by: number): Rect => ({
  x: x - by,
  y: y - by,
  w: w + by * 2,
  h: h + by * 2,
})

function meet(a: Rect, b: Rect): Rect | null {
  const shared = clipped(a, b)
  return shared.w >= crossing && shared.h >= crossing ? shared : null
}

const contains = (outer: Rect, inner: Rect) =>
  outer.x <= inner.x && outer.y <= inner.y && right(outer) >= right(inner) && bottom(outer) >= bottom(inner)

const written = (line: ResolvedLine) => line.runs.some((run) => run.text.trim() !== "")

const wordless = (node: Resolved): boolean => node.text === null || !node.text.lines.some(written)

function inkOf(line: ResolvedLine, x: number, y: number): Rect {
  const free = Math.max(0, line.w - line.ink)
  const shift = line.align === "center" ? free / 2 : line.align === "right" ? free : 0
  const left = line.label === undefined ? x + line.x + shift : x + line.label.x
  const em = Math.min(line.h, Math.max(...line.runs.map((run) => run.size)))
  return { x: left, y: y + line.y + (line.h - em) / 2, w: x + line.x + shift + line.ink - left, h: em }
}

const filled = (node: Resolved) => node.fills.some((paint) => paint.opacity > 0)
const painted = (node: Resolved) => filled(node) || node.strokes.length > 0

function paintedArea(node: Resolved, box: Rect): readonly Rect[] {
  const sides = node.stroke?.sides
  if (filled(node) || sides === undefined) return [box]
  const { t = 0, r = 0, b = 0, l = 0 } = sides
  return [
    { x: box.x, y: box.y, w: box.w, h: t },
    { x: right(box) - r, y: box.y, w: r, h: box.h },
    { x: box.x, y: bottom(box) - b, w: box.w, h: b },
    { x: box.x, y: box.y, w: l, h: box.h },
  ].filter((strip) => strip.w > 0 && strip.h > 0)
}

function place(slide: Slide, node: Resolved, x: number, y: number, ancestors: readonly Spin[], faded = 1): Placed {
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
  judgeKids(slide, laid)
  const measured = node.text !== null && !unread(slide, node.id)
  const lines = node.text === null || !measured ? [] : node.text.lines.filter(written)
  const inked = lines.map((line) => ({ ink: mapRect(chain, inkOf(line, box.x, box.y)), runs: line.runs }))
  const ownInk = inked.map((line) => line.ink)
  const id = readNodeId(node.id)
  if (shown && id !== undefined) {
    if (ownInk.length > 0) slide.letters.push({ id, inks: ownInk, label: plate })
    if (slide.rules.contrast !== undefined && inked.length > 0) {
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
  const frame = mapRect(chain, box)
  const line = node.geometry?.kind === "line"
  const content = line
    ? null
    : painted(node)
      ? union(paintedArea(node, box).map((area) => mapRect(chain, area)))
      : union(laid.flatMap((kid) => (kid.content === null ? kid.inks : [kid.content])))
  const bounds = union([frame, ...inks, ...laid.map((kid) => kid.bounds)]) ?? frame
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
  for (const { id: line, code, route, heads = [], attached, under } of slide.strokes) {
    const crosses = code === "rule-crosses-text" ? routeCrosses : strokeCrosses
    const over = slide.backings.slice(under).filter(opaque)
    const seen = (area: Rect) => !over.some((cover) => contains(cover.area, area))
    const headCrosses = (ink: Rect) =>
      heads.some((head) => {
        const area = clipped(ink, head.box)
        return area.w > 0 && area.h > 0 && head.overlaps(ink) && seen(area)
      })
    for (const { id: text, inks, label } of slide.letters) {
      const shaft = line !== text && !attached.has(text)
      const ownHead = line === text && label !== null && headCrosses(expanded(label.box, arrowLabelClearance))
      if (
        ownHead ||
        inks.some(
          (ink) =>
            (shaft && route !== null && crosses(route, ink, crossing) && seen(clipped(ink, route.box))) ||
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
  const extra = loneWordExtra(slide.measure, slide.theme, text, lines, width)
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
  const sizes = node.text.lines.flatMap((line) =>
    line.runs.filter((run) => run.text.trim() !== "").map((run) => run.size),
  )
  const min = Math.round(onSlide(slide, slide.rules.readable))
  const size = Math.min(...sizes)
  if (sizes.length > 0 && size < min) slide.found.push({ code: "small-text", node: stored.id, size, min })
}

function crossed(back: Placed, front: Placed): Rect | null {
  const meets: Rect[] = []
  const add = (a: readonly Rect[], b: readonly Rect[]) => {
    for (const one of a)
      for (const two of b) {
        const shared = meet(one, two)
        if (shared !== null) meets.push(shared)
      }
  }
  add(back.inks, front.inks)
  if (front.content !== null) add(back.inks, [front.content])
  const frontInk = union(front.inks)
  if (back.content !== null && frontInk !== null && !contains(back.content, frontInk)) add(front.inks, [back.content])
  return union(meets)
}

const rounded = (rect: Rect): Rect => ({
  x: Math.round(rect.x),
  y: Math.round(rect.y),
  w: Math.round(rect.w),
  h: Math.round(rect.h),
})

function judgeKids(slide: Slide, kids: readonly Placed[]): void {
  if (kids.every(({ inks }) => inks.length === 0)) return
  for (const [at, back] of kids.entries())
    for (const front of kids.slice(at + 1)) {
      const area = crossed(back, front)
      if (area === null) continue
      const [node, other] = back.inks.length > 0 ? [back.node.id, front.node.id] : [front.node.id, back.node.id]
      slide.found.push({ code: "overlap", node: node as NodeId, with: other as NodeId, area: rounded(area) })
    }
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

export function slideLayoutProblems(
  doom: Doom,
  id: NodeId,
  layers: readonly Resolved[],
  measure: Measure,
  rules: ProblemRules,
  missing: MissingGlyphs = new Map(),
): readonly LayoutProblem[] {
  const { theme, size } = deckOf(doom)
  const found: LayoutProblem[] = []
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
  }
  const tops = layers.map((node) => place(slide, node, 0, 0, []))
  judgeKids(slide, tops)
  found.push(...labelCovers(slide.covers, slide.areas, found))
  judgeStrokes(slide)
  for (const top of tops) judgeEdges(slide, top)
  return found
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

const laysOut = (prop: string) =>
  prop === "theme" || prop === "size" || prop.startsWith("theme.fonts.") || prop.startsWith("theme.textStyles.")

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
