import { deckOf, propOf } from "../model/index.js"
import type { Doom, NodeId, Rect, Resolved } from "../model/index.js"
import { readNodeId } from "../model/index.js"
import { type EmptyBand, type Item, type Room, emptyBand } from "./empty-band.js"
import { bottom, right, union } from "./layout-rects.js"

export type ShapeProblem = { readonly node: NodeId } & (
  | { readonly code: "squeezed-chart"; readonly band: number; readonly under: number }
  | {
      readonly code: "body-gap"
      readonly gap: number
      readonly usual: number
      readonly lines: number
      readonly shared: number
      readonly of: number
      readonly box?: Rect
    }
  | { readonly code: "source-moves"; readonly y: number; readonly usual: number; readonly on: NodeId }
)

type Squeeze = { readonly node: NodeId; readonly band: number; readonly under: number }

export type SlideShape = {
  readonly slide: NodeId
  readonly height: number
  readonly title: { readonly node: NodeId; readonly bottom: number; readonly lines: number } | null
  readonly body: {
    readonly top: number
    readonly bottom: number
    readonly fills: boolean
    readonly x: number
    readonly w: number
  } | null
  readonly source: { readonly node: NodeId; readonly top: number; readonly last: number } | null
  readonly floor: number
  readonly squeeze: Squeeze | null
  readonly band: EmptyBand | null
  readonly items: readonly Item[] | null
  readonly room: Room
}

export type ShapeRules = {
  readonly titleZone: number
  readonly sourceZone: number
  readonly bodyTop: number
  readonly lineWidth: number
  readonly markWidth: number
  readonly underReach: number
  readonly emptyBand: number
  readonly squeezed: number
  readonly gapSlack: number
  readonly sourceSlack: number
  readonly sparseBlocks: readonly string[]
  readonly spare?: (node: NodeId, box: Rect) => number
}

const fewLines = 2
const marksInRow = 3
const fewestSlides = 3
const backdrop = 0.95
const hairline = 0.01

type Placed = {
  readonly id: NodeId | undefined
  readonly node: Resolved
  readonly parent: NodeId | undefined
  readonly rect: Rect
  readonly root: Rect
  readonly from: NodeId | undefined
  readonly lines: readonly Rect[]
  readonly painted: boolean
}

const shown = (node: Resolved) => node.opacity > 0
const filled = (node: Resolved) => node.fills.some((paint) => paint.opacity > 0)
const stroked = (node: Resolved) => node.strokes.some((paint) => paint.opacity > 0) && (node.stroke?.weight ?? 0) > 0

function placeAll(layers: readonly Resolved[]): readonly Placed[] {
  const all: Placed[] = []
  const walk = (node: Resolved, x: number, y: number, parent: NodeId | undefined, root?: Rect, from?: NodeId) => {
    if (!shown(node)) return
    const rect = { x: x + node.box.x, y: y + node.box.y, w: node.box.w, h: node.box.h }
    const lines = (node.text?.lines ?? [])
      .filter((line) => line.runs.some((run) => run.text.trim() !== ""))
      .map((line) => ({ x: rect.x + line.x, y: rect.y + line.y, w: line.w, h: line.h }))
    const id = readNodeId(node.id)
    const top = root ?? rect
    const outer = root === undefined ? id : from
    all.push({
      id,
      node,
      parent,
      rect,
      root: top,
      from: outer,
      lines,
      painted: !node.mask && (filled(node) || stroked(node)),
    })
    const origin = node.box.fit?.origin
    for (const kid of node.children)
      walk(kid, rect.x - (origin?.x ?? 0), rect.y - (origin?.y ?? 0), id ?? parent, top, outer)
  }
  for (const layer of layers) walk(layer, 0, 0, undefined)
  return all
}

const inkOf = (each: Placed): Rect | null =>
  each.lines.length > 0 ? union(each.lines) : each.painted ? each.rect : null
const wordsOf = (each: Placed) => union(each.lines)!
const across = (a: Rect, b: Rect) => a.x < right(b) && right(a) > b.x

function squeezeOf(
  rules: ShapeRules,
  placed: readonly Placed[],
  source: NodeId | undefined,
  wide: number,
  high: number,
  body: number,
): Squeeze | null {
  const marks = placed.filter(
    ({ node, rect, painted, lines }) =>
      painted &&
      filled(node) &&
      lines.length === 0 &&
      node.children.length === 0 &&
      (node.geometry === null || node.geometry.kind === "rect") &&
      rect.w >= rules.markWidth * wide,
  )
  const rows = new Map<number, Placed[]>()
  for (const mark of marks) {
    const width = Math.round(mark.rect.w)
    rows
      .set(width, rows.get(width) ?? [])
      .get(width)!
      .push(mark)
  }
  const row = [...rows.values()]
    .filter(
      (each) =>
        new Set(each.map(({ rect }) => Math.round(rect.x))).size >= marksInRow &&
        new Set(each.map(({ rect }) => Math.round(rect.h))).size > 1,
    )
    .toSorted((a, b) => b.length - a.length)[0]
  const span = row === undefined ? null : union(row.map(({ rect }) => rect))
  if (row === undefined || span === null) return null
  const step = rules.underReach * high
  const hanging = placed
    .filter(
      ({ id, lines, rect, painted }) =>
        id !== source && !painted && lines.length > 0 && rect.y >= bottom(span) - 1 && across(rect, span),
    )
    .toSorted((a, b) => a.rect.y - b.rect.y)
  let reach = bottom(span) + step
  let under = 0
  for (const each of hanging) {
    if (each.rect.y > reach) break
    const end = bottom(wordsOf(each))
    under = Math.max(under, end - bottom(span))
    reach = Math.max(reach, end + step)
  }
  if (span.h >= rules.squeezed * body || under <= span.h) return null
  const holder = row[0]!.parent
  return { node: holder ?? row[0]!.id!, band: Math.round(span.h), under: Math.round(under) }
}

function itemsOf(content: readonly Placed[], made: (id: NodeId | undefined) => string | undefined): readonly Item[] {
  const items = new Map<NodeId, Placed[]>()
  for (const each of content) {
    const key = each.from ?? each.id
    if (key !== undefined)
      items
        .set(key, items.get(key) ?? [])
        .get(key)!
        .push(each)
  }
  return [...items].map(([id, members]) => {
    const block = made(id) !== undefined
    return {
      id,
      block,
      rects: block ? [union(members.map((each) => inkOf(each)!))!] : members.map((each) => inkOf(each)!),
      ...(block ? { frame: members[0]!.root } : {}),
      marks: members.filter(({ painted, lines }) => painted && lines.length === 0).length,
    }
  })
}

function titleGroup(placed: readonly Placed[], titled: Placed, wide: number): readonly Placed[] {
  const end = bottom(wordsOf(titled))
  const under = placed.find((each) => {
    if (each === titled || each.parent !== undefined || each.painted || each.lines.length === 0) return false
    const words = wordsOf(each)
    return each.rect.w >= wide && words.y >= end - 1 && words.y - end <= each.lines[0]!.h && across(words, titled.rect)
  })
  return under === undefined ? [titled] : [titled, under]
}

export function slideShape(doom: Doom, slide: NodeId, layers: readonly Resolved[], rules: ShapeRules): SlideShape {
  const { w, h } = deckOf(doom).size
  const placed = placeAll(layers).filter(
    ({ rect }) => !(rect.x <= 0 && rect.y <= 0 && rect.w * rect.h >= backdrop * w * h),
  )
  const worded = placed.filter((each) => each.lines.length > 0 && each.id !== undefined)
  const titled = worded
    .filter(
      ({ id, rect }) =>
        propOf(doom.nodes.get(id!), "text")?.style === "title" &&
        rect.w >= rules.lineWidth * w &&
        rect.y < rules.titleZone * h,
    )
    .toSorted((a, b) => a.rect.y - b.rect.y)[0]
  const group = titled === undefined ? [] : titleGroup(placed, titled, rules.lineWidth * w)
  const lowest = worded.toSorted((a, b) => b.rect.y - a.rect.y)[0]
  const sourced =
    titled !== undefined &&
    lowest !== undefined &&
    !group.includes(lowest) &&
    propOf(doom.nodes.get(lowest.id!), "text")?.style === "caption" &&
    lowest.rect.y >= rules.sourceZone * h &&
    lowest.rect.w >= rules.lineWidth * w &&
    lowest.lines.length <= fewLines
      ? lowest
      : undefined
  const source =
    sourced === undefined
      ? null
      : { node: sourced.id!, top: wordsOf(sourced).y, last: Math.max(...sourced.lines.map(({ y }) => y)) }
  const title =
    titled === undefined
      ? null
      : {
          node: titled.id!,
          bottom: Math.max(...group.map((each) => bottom(wordsOf(each)))),
          lines: group.reduce((sum, each) => sum + each.lines.length, 0),
        }
  const floor = source?.top ?? h - (titled?.rect.y ?? 0)
  const content = placed.filter((each) => {
    if (group.includes(each) || each === sourced) return false
    const ink = inkOf(each)
    return ink !== null && (title === null || ink.y >= title.bottom - 1)
  })
  const placedAt = (each: Placed) => (title !== null && each.root.y >= title.bottom - 1 ? each.root.y : inkOf(each)!.y)
  const made = (id: NodeId | undefined) => (id === undefined ? undefined : propOf(doom.nodes.get(id), "origin")?.block)
  const held = union(content.map((each) => (made(each.from) === undefined ? inkOf(each)! : each.root)))
  const sparse = placed.some(({ id }) => rules.sparseBlocks.includes(made(id) ?? ""))
  const few =
    content.reduce((sum, each) => sum + each.lines.length, 0) <= fewLines &&
    !content.some((each) => each.lines.length === 0 && each.rect.h > hairline * h)
  const beside =
    title !== null &&
    placed.some(
      ({ painted, rect }) => painted && rect.w > hairline * w && rect.y < title.bottom - 1 && bottom(rect) >= floor - 1,
    )
  const body =
    held === null
      ? null
      : {
          top: Math.min(...content.map(placedAt)),
          bottom: bottom(held),
          fills: !sparse && !few && !beside,
          x: Math.round(held.x),
          w: Math.round(held.w),
        }
  const squeeze =
    body === null || title === null ? null : squeezeOf(rules, placed, sourced?.id, w, h, floor - title.bottom)
  const top = Math.max(rules.bodyTop * h, title?.bottom ?? 0)
  const room = { body: { x: 0, y: top, w, h: floor - top }, band: rules.emptyBand * h, slack: rules.gapSlack * h }
  const items = body === null || title === null || !body.fills ? null : itemsOf(content, made)
  const spare = rules.spare === undefined ? {} : { spare: rules.spare }
  const band = items === null ? null : emptyBand(slide, items, { ...room, ...spare })
  return { slide, height: h, title, body, source, floor, squeeze, band, items, room }
}

function usualOf(values: readonly number[]): number {
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts].toSorted((a, b) => b[1] - a[1] || b[0] - a[0])[0]![0]
}

type Gap = { readonly shape: SlideShape; readonly gap: number; readonly lines: number }
type Usual = { readonly gap: number; readonly shared: number }

const near = (a: number, b: number, slack: number) => Math.abs(a - b) <= slack

function usualOfGaps(gaps: readonly Gap[], slack: number): Usual | null {
  const ranked = gaps
    .map(({ gap }) => ({
      gap,
      shared: gaps.filter((each) => near(each.gap, gap, slack)).length,
      same: gaps.filter((each) => each.gap === gap).length,
    }))
    .toSorted((a, b) => b.shared - a.shared || b.same - a.same || a.gap - b.gap)[0]
  return ranked === undefined || gaps.length < fewestSlides || ranked.shared * 2 <= gaps.length ? null : ranked
}

function gapsOf(shapes: readonly SlideShape[], rules: ShapeRules): ReadonlyMap<number, readonly Gap[]> {
  const kinds = new Map<number, Gap[]>()
  for (const shape of shapes) {
    const { height, title, body, floor } = shape
    if (title === null || body === null || !body.fills) continue
    const air = (rules.emptyBand * height) / 2
    const top = Math.max(rules.bodyTop * height, title.bottom)
    if (body.top - top >= air && floor - body.bottom >= air) continue
    kinds.set(title.lines, [
      ...(kinds.get(title.lines) ?? []),
      { shape, gap: Math.round(body.top - title.bottom), lines: title.lines },
    ])
  }
  return kinds
}

function oddGaps(gaps: readonly Gap[], slack: number): readonly ShapeProblem[] {
  const usual = usualOfGaps(gaps, slack)
  if (usual === null) return []
  return gaps
    .filter(({ gap }) => !near(gap, usual.gap, slack))
    .map(({ shape, gap, lines }) => {
      const by = usual.gap - gap
      const { body, floor } = shape
      const top = body!.top + by
      const foot = by > 0 && body!.bottom + by > floor && body!.bottom > top
      return {
        code: "body-gap",
        node: shape.slide,
        gap,
        usual: usual.gap,
        lines,
        shared: usual.shared,
        of: gaps.length,
        ...(foot ? { box: { x: body!.x, y: Math.round(top), w: body!.w, h: Math.round(body!.bottom - top) } } : {}),
      }
    })
}

export function deckBands(shapes: readonly SlideShape[], rules: ShapeRules): ReadonlyMap<NodeId, EmptyBand | null> {
  const slack = rules.gapSlack * (shapes[0]?.height ?? 0)
  const usual = new Map([...gapsOf(shapes, rules)].map(([lines, gaps]) => [lines, usualOfGaps(gaps, slack)?.gap]))
  const bands = new Map<NodeId, EmptyBand | null>()
  for (const { slide, title, items, room, floor } of shapes) {
    const gap = usual.get(title?.lines ?? 0)
    if (title === null || items === null || gap === undefined) continue
    const top = title.bottom + Math.max(0, gap)
    if (!near(top, room.body.y, room.slack))
      bands.set(slide, emptyBand(slide, items, { ...room, body: { ...room.body, y: top, h: floor - top } }))
  }
  return bands
}

export function shapeProblems(shapes: readonly SlideShape[], rules: ShapeRules): readonly ShapeProblem[] {
  const found: ShapeProblem[] = []
  for (const { squeeze } of shapes) if (squeeze !== null) found.push({ code: "squeezed-chart", ...squeeze })
  const height = shapes[0]?.height ?? 0
  for (const gaps of gapsOf(shapes, rules).values()) found.push(...oddGaps(gaps, rules.gapSlack * height))
  const sources = shapes.flatMap(({ source }) => (source === null ? [] : [{ ...source, y: Math.round(source.last) }]))
  if (sources.length < 2) return found
  const usual = usualOf(sources.map(({ y }) => y))
  const on = shapes.find(({ source }) => source !== null && Math.round(source.last) === usual)!.slide
  for (const { node, y } of sources)
    if (Math.abs(y - usual) > rules.sourceSlack * height) found.push({ code: "source-moves", node, y, usual, on })
  return found
}
