import { type Doom, descendantsOf, type NodeId, pathSegments, propOf, readNodeId, type Resolved } from "@airdesign/doom"

import { definitionNamed } from "./catalog/index.js"
import { valuesLeftOut } from "./families/charts/index.js"
import { quote } from "./tree/index.js"

export type LabelProblem = {
  readonly code: "numbers-touch" | "label-on-mark"
  readonly node: NodeId
  readonly with: NodeId
  readonly says: string
}

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Point = { readonly x: number; readonly y: number }
type Said = {
  readonly id: NodeId
  readonly words: string
  readonly inks: readonly Rect[]
  readonly block: NodeId | undefined
  readonly plated: boolean
  readonly box: Rect
}
type Mark = {
  readonly block: NodeId
  readonly name: string
  readonly kind: "line" | "solid" | "dot"
  readonly box: Rect
  readonly pairs: readonly (readonly [Point, Point])[]
}

const apart = 4
const clear = 8
const thin = 3
const shared = 0.5
const oneSize = 0.75
const digit = /\p{Nd}/u
const longest = 16
const figure = /^[~≈<>+\-−–$€£¥(]{0,3}\p{Nd}[\p{Nd}\p{No}.,\u00a0 ]*[%x]?\p{L}{0,3}\)?$/u
const isFigure = (words: string) => {
  const said = words.trim()
  return said.length <= longest && figure.test(said)
}
const exhibit = "prove"
const pointValues: Readonly<Record<string, string>> = { line: 'props: { values: "all" }' }

const painted = (node: Resolved) =>
  node.fills.some(({ opacity }) => opacity > 0) || node.strokes.some(({ opacity }) => opacity > 0)
const filled = (node: Resolved) => node.fills.some(({ opacity }) => opacity > 0)

const inside = (rect: Rect, { x, y }: Point) => x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h

function crosses(rect: Rect, from: Point, to: Point): boolean {
  if (inside(rect, from) || inside(rect, to)) return true
  let low = 0
  let high = 1
  const dx = to.x - from.x
  const dy = to.y - from.y
  for (const [p, q] of [
    [-dx, from.x - rect.x],
    [dx, rect.x + rect.w - from.x],
    [-dy, from.y - rect.y],
    [dy, rect.y + rect.h - from.y],
  ] as const) {
    if (p === 0) {
      if (q <= 0) return false
      continue
    }
    const t = q / p
    if (p < 0) low = Math.max(low, t)
    else high = Math.min(high, t)
    if (low >= high) return false
  }
  return true
}

const meets = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const holds = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h
const inset = ({ x, y, w, h }: Rect, by: number): Rect => ({ x: x + by, y: y + by, w: w - by * 2, h: h - by * 2 })

function pairsOf(d: string, at: Point): readonly (readonly [Point, Point])[] {
  const pairs: (readonly [Point, Point])[] = []
  let from: Point | undefined
  let start: Point | undefined
  for (const segment of pathSegments(d)) {
    if (segment.kind === "close") {
      if (from !== undefined && start !== undefined) pairs.push([from, start])
      from = start
      continue
    }
    const to = { x: at.x + segment.to.x, y: at.y + segment.to.y }
    if (segment.kind === "move") start = to
    else if (from !== undefined) pairs.push([from, to])
    from = to
  }
  return pairs
}

function inksOf(node: Resolved, at: Point): readonly Rect[] {
  return (node.text?.lines ?? [])
    .filter((line) => line.runs.some(({ text }) => text.trim() !== ""))
    .map((line) => {
      const free = Math.max(0, line.w - line.ink)
      const shift = line.align === "center" ? free / 2 : line.align === "right" ? free : 0
      const em = Math.min(line.h, Math.max(...line.runs.map(({ size }) => size)))
      return { x: at.x + line.x + shift, y: at.y + line.y + (line.h - em) / 2, w: line.ink, h: em }
    })
}

type Walk = { readonly block: NodeId | undefined; readonly chart: boolean; readonly plated: boolean }

function readSlide(fold: Doom, layers: readonly Resolved[]) {
  const said: Said[] = []
  const marks: Mark[] = []
  const markOf = (node: Resolved, box: Rect, block: NodeId) => {
    const name = propOf(fold.nodes.get(node.id as NodeId), "name") ?? node.id
    const { geometry } = node
    if (geometry?.kind === "path")
      return filled(node) ? undefined : ({ block, name, kind: "line", box, pairs: pairsOf(geometry.d, box) } as const)
    if (geometry?.kind === "ellipse") return { block, name, kind: "dot", box, pairs: [] } as const
    if (Math.min(box.w, box.h) >= thin && filled(node)) return { block, name, kind: "solid", box, pairs: [] } as const
    return undefined
  }
  const walk = (node: Resolved, x: number, y: number, { block, chart, plated }: Walk) => {
    if (node.opacity <= 0) return
    const at = { x: x + node.box.x, y: y + node.box.y }
    const box = { ...at, w: node.box.w, h: node.box.h }
    const id = readNodeId(node.id)
    const origin = propOf(fold.nodes.get(node.id as NodeId), "origin")
    const own = block === undefined && origin !== undefined && id !== undefined
    const holder = own ? id : block
    const charted = own ? definitionNamed(origin.block)?.need === exhibit : chart
    const inks = inksOf(node, at)
    if (inks.length > 0 && id !== undefined)
      said.push({
        id,
        words: (node.text?.lines ?? []).flatMap(({ runs }) => runs.map(({ text }) => text)).join(" "),
        inks,
        block: holder,
        plated: plated || filled(node),
        box,
      })
    else if (charted && holder !== undefined && node.children.length === 0 && painted(node)) {
      const mark = markOf(node, box, holder)
      if (mark !== undefined) marks.push(mark)
    }
    const shift = node.box.fit?.origin
    const next = { block: holder, chart: charted, plated: plated || (holder === undefined && filled(node)) }
    for (const kid of node.children) walk(kid, at.x - (shift?.x ?? 0), at.y - (shift?.y ?? 0), next)
  }
  for (const layer of layers) walk(layer, 0, 0, { block: undefined, chart: false, plated: false })
  return { said, marks }
}

function gapOf(one: Rect, two: Rect): number | undefined {
  const across = Math.min(one.y + one.h, two.y + two.h) - Math.max(one.y, two.y)
  if (across <= Math.min(one.h, two.h) * shared) return undefined
  return Math.max(two.x - (one.x + one.w), one.x - (two.x + two.w))
}

const whole = (value: number) => Math.round(value)

type Touch = {
  readonly hand: Said
  readonly other: Said
  readonly gap: number
  readonly ink: Rect
  readonly near: Rect
}

function touching(said: readonly Said[]): readonly Touch[] {
  const found: Touch[] = []
  const numbered = said.filter(({ words }) => isFigure(words))
  for (const [at, one] of numbered.entries())
    for (const two of numbered.slice(at + 1)) {
      if (one.block !== undefined && two.block !== undefined) continue
      for (const ink of one.inks)
        for (const near of two.inks) {
          const gap = gapOf(ink, near)
          if (gap === undefined || gap < 0 || gap >= apart) continue
          if (Math.min(ink.h, near.h) < Math.max(ink.h, near.h) * oneSize) continue
          const handIsTwo = two.block === undefined
          found.push({
            hand: handIsTwo ? two : one,
            other: handIsTwo ? one : two,
            gap,
            ink: handIsTwo ? near : ink,
            near: handIsTwo ? ink : near,
          })
        }
    }
  return found
}

function moveFor(said: readonly Said[], { hand, ink, near, gap }: Touch): number | undefined {
  const right = ink.x >= near.x
  const shifts = [
    right ? clear - gap : -(clear - gap),
    right ? -(ink.w + near.w + gap + clear) : ink.w + near.w + gap + clear,
  ]
  for (const shift of shifts) {
    const moved = { ...ink, x: ink.x + shift }
    const free = said.every(
      (other) => other === hand || other.inks.every((each) => (gapOf(moved, each) ?? apart) >= apart),
    )
    if (free && moved.x >= 0) return whole(hand.box.x + shift)
  }
  return undefined
}

function touchProblems(said: readonly Said[]): readonly LabelProblem[] {
  const reported = new Set<string>()
  return touching(said).flatMap((touch) => {
    const { hand, other, gap } = touch
    const key = [hand.id, other.id].sort().join(" ")
    if (reported.has(key)) return []
    reported.add(key)
    const how = `come ${String(whole(gap))} px from`
    const x = moveFor(said, touch)
    const fix =
      x === undefined
        ? `give one of them its own row, or set the row in a smaller size, so the numbers keep ${String(apart)} px apart.`
        : `move it with update({ target: "${hand.id}", box: { x: ${String(x)} } }), so the numbers keep ${String(apart)} px apart.`
    return [
      {
        code: "numbers-touch" as const,
        node: hand.id,
        with: other.id,
        says: `its number ${quote(hand.words)} and ${quote(other.words)} in ${other.id} ${how} each other and read as one number; ${fix}`,
      },
    ]
  })
}

function onMark(ink: Rect, mark: Mark): boolean {
  const core = inset(ink, 1)
  if (core.w <= 0 || core.h <= 0) return false
  if (mark.kind === "line") return mark.pairs.some(([from, to]) => crosses(core, from, to))
  return meets(core, mark.box) && !holds(mark.box, ink)
}

function markProblems(fold: Doom, said: readonly Said[], marks: readonly Mark[]): readonly LabelProblem[] {
  return said.flatMap((text) => {
    if (text.block !== undefined || text.plated) return []
    const mark = marks.find((each) => text.inks.some((ink) => onMark(ink, each)))
    if (mark === undefined) return []
    const block = propOf(fold.nodes.get(mark.block), "origin")?.block ?? ""
    const prop = digit.test(text.words) ? pointValues[block] : undefined
    const fix =
      prop === undefined
        ? "move it clear of the chart's marks."
        : `let the block print its values with update({ target: "${mark.block}", ${prop} }) and remove({ target: "${text.id}" }).`
    return [
      {
        code: "label-on-mark" as const,
        node: text.id,
        with: mark.block,
        says: `its words ${quote(text.words)} sit on ${quote(mark.name)}, a mark of the chart ${mark.block}; ${fix}`,
      },
    ]
  })
}

export function labelProblems(fold: Doom, layers: readonly Resolved[]): readonly LabelProblem[] {
  const { said, marks } = readSlide(fold, layers)
  return [...touchProblems(said), ...markProblems(fold, said, marks)]
}

export function valuesNote(fold: Doom, node: NodeId): string | undefined {
  const origin = propOf(fold.nodes.get(node), "origin")
  const props = origin?.props as
    | { readonly values?: unknown; readonly series?: unknown; readonly focus?: unknown }
    | undefined
  if (origin?.block !== "line" || props === undefined || (props.values !== "all" && props.values !== "key"))
    return undefined
  const series = Array.isArray(props.series) ? (props.series as readonly (readonly [string, unknown])[]) : []
  const lead = typeof props.focus === "string" ? props.focus : series[0]?.[0]
  const only = props.values === "key" && lead !== "" ? lead : undefined
  const left = valuesLeftOut(
    fold,
    descendantsOf(fold, node).map(({ id }) => id),
    props.series,
    only,
    props.values === "key",
  )
  if (left === undefined) return undefined
  return `(values: ${String(left.shown)} of ${String(left.asked)} printed; the rest would sit on a line or touch a label, so it kept the first, highest and lowest first; a wider or taller box prints more)`
}
