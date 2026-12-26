import {
  type DeckValues,
  type Doom,
  type NodeId,
  type Props,
  type Resolved,
  type ProductSize,
  type Theme,
  propOf,
  type slideShape,
} from "@airdesign/doom"

import { definitionNamed, leastBox, widthToHold } from "./catalog/index.js"
import { waitingMeshesOf } from "./families/figures/index.js"
import { CallBudgetError } from "./tree/index.js"
import { claimOf, type Figure, figuresIn, roundsTo, sameFigure } from "./title-figures.js"
import { variablesOf } from "./variables/index.js"

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Shape = ReturnType<typeof slideShape>
type Look = { readonly theme: Theme; readonly size: ProductSize; readonly values?: DeckValues | undefined }

export type TitleNumber = {
  readonly code: "title-number"
  readonly node: NodeId
  readonly figure: string
  readonly value: string
  readonly panel: Rect
  readonly fix:
    | { readonly kind: "box"; readonly exhibit: NodeId; readonly box: Rect; readonly others: number }
    | { readonly kind: "fit"; readonly from: Rect; readonly box: Rect }
    | { readonly kind: "put" }
}

export type PanelNumber = {
  readonly code: "panel-number"
  readonly node: NodeId
  readonly value: string
  readonly near?: string
}

const panelBlock = "headline-number"
const exhibitNeed = "prove"
const handMarks = 3
const handNumbers = 6
const large = 2
const year = /^(?:19|20)\d\d$/u
const digit = /\d/u

type Said = {
  readonly top: string
  readonly words: string
  readonly size: number
  readonly ink: Rect | null
}

type Item = {
  readonly id: string
  readonly rect: Rect
  readonly origin: Props["origin"] | undefined
  readonly marks: number
}

const painted = (node: Resolved) =>
  node.fills.some(({ opacity }) => opacity > 0) || node.strokes.some(({ opacity }) => opacity > 0)

function unionOf(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null
  const x = Math.min(...rects.map((each) => each.x))
  const y = Math.min(...rects.map((each) => each.y))
  return {
    x,
    y,
    w: Math.max(...rects.map((each) => each.x + each.w)) - x,
    h: Math.max(...rects.map((each) => each.y + each.h)) - y,
  }
}

const whole = ({ x, y, w, h }: Rect): Rect => ({
  x: Math.round(x),
  y: Math.round(y),
  w: Math.round(w),
  h: Math.round(h),
})

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

function readSlide(fold: Doom, layers: readonly Resolved[], skip: ReadonlySet<string>) {
  const said: Said[] = []
  const items: Item[] = []
  const walk = (node: Resolved, x: number, y: number, top: string, item: { marks: number }) => {
    if (node.opacity <= 0) return
    const at = { x: x + node.box.x, y: y + node.box.y }
    const lines = (node.text?.lines ?? []).filter((line) => line.runs.some(({ text }) => text.trim() !== ""))
    if (lines.length > 0) {
      const style = propOf(fold.nodes.get(node.id as NodeId), "text")?.style
      if (style !== "title")
        said.push({
          top,
          words: lines.flatMap(({ runs }) => runs.map(({ text }) => text)).join(" "),
          size: Math.max(...lines.flatMap(({ runs }) => runs.map(({ size }) => size))),
          ink: unionOf(lines.map((line) => ({ x: at.x + line.x, y: at.y + line.y, w: line.w, h: line.h }))),
        })
    } else if (painted(node) && node.children.length === 0) item.marks += 1
    const origin = node.box.fit?.origin
    for (const kid of node.children) walk(kid, at.x - (origin?.x ?? 0), at.y - (origin?.y ?? 0), top, item)
  }
  for (const layer of layers) {
    const style = propOf(fold.nodes.get(layer.id as NodeId), "text")?.style
    if (skip.has(layer.id) || style === "title") continue
    const item = { marks: 0 }
    const before = said.length
    walk(layer, 0, 0, layer.id, item)
    const own = said.slice(before)
    const words = own.length === 1 && layer.children.length === 0 ? own[0]!.ink : null
    items.push({
      id: layer.id,
      rect: words ?? { x: layer.box.x, y: layer.box.y, w: layer.box.w, h: layer.box.h },
      origin: propOf(fold.nodes.get(layer.id as NodeId), "origin"),
      marks: item.marks,
    })
  }
  return { said, items }
}

function panelProblems(
  claims: readonly Figure[],
  said: readonly Said[],
  panels: readonly Item[],
): readonly PanelNumber[] {
  return panels.flatMap(({ id, origin }) => {
    const value = String((origin?.props as { value?: unknown } | undefined)?.value ?? "").trim()
    const figure = figuresIn(value, true)[0]
    if (figure === undefined) return []
    const node = id as NodeId
    if (!claims.some((claim) => sameFigure(claim, figure) || roundsTo(figure, claim)))
      return [{ code: "panel-number" as const, node, value }]
    const labels = said
      .filter(({ top }) => top !== id)
      .flatMap(({ words }) => figuresIn(words, true).filter(({ unit }) => unit !== "" && unit === figure.unit))
    if (labels.some((label) => roundsTo(label, figure))) return []
    const near = labels.find((label) => Math.abs(Math.abs(label.value) - Math.abs(figure.value)) <= figure.step)
    return near === undefined ? [] : [{ code: "panel-number" as const, node, value, near: near.said }]
  })
}

function shownLarge(claims: readonly Figure[], said: readonly Said[]): boolean {
  if (said.length === 0) return false
  const floor = large * median(said.map(({ size }) => size))
  return said.some(
    ({ words, size }) =>
      size >= floor &&
      figuresIn(words, true).some(
        (shown) => claims.some(({ unit }) => unit === shown.unit) || (shown.unit === "" && !year.test(shown.said)),
      ),
  )
}

const isExhibit = (items: readonly Item[], said: readonly Said[]) =>
  items.some(({ origin }) => origin !== undefined && definitionNamed(origin.block)?.need === exhibitNeed) ||
  (items.reduce((sum, { marks }) => sum + marks, 0) >= handMarks &&
    said.filter(({ words }) => digit.test(words)).length >= handNumbers)

export function headlineProblems(
  fold: Doom,
  slide: NodeId,
  layers: readonly Resolved[],
  shape: Shape,
  look: Look,
): readonly (TitleNumber | PanelNumber)[] {
  const { title } = shape
  if (title === null) return []
  const claims = figuresIn(propOf(fold.nodes.get(title.node), "text")?.chars ?? "")
  const paneled = layers.some(({ id }) => propOf(fold.nodes.get(id as NodeId), "origin")?.block === panelBlock)
  if (claims.length === 0 && !paneled) return []
  const skip = new Set<string>([title.node, ...(shape.source === null ? [] : [shape.source.node])])
  const { said, items } = readSlide(fold, layers, skip)
  const content = items.filter(({ rect }) => rect.y >= title.bottom - 1)
  const panels = content.filter(({ origin }) => origin?.block === panelBlock)
  if (panels.length > 0) return panelProblems(claims, said, panels)
  const claim = claimOf(claims)
  if (claim === undefined || shownLarge(claims, said) || !isExhibit(content, said)) return []
  return placed(fold, slide, claim, content, shape, look)
}

const widths = new WeakMap<Theme, WeakMap<object, Map<string, number | undefined>>>()

function heldWidth(
  origin: Props["origin"],
  look: Look,
  room: { readonly w: number; readonly h: number },
  widest: number,
) {
  const byTheme = widths.get(look.theme) ?? widths.set(look.theme, new WeakMap()).get(look.theme)!
  const known = byTheme.get(origin) ?? byTheme.set(origin, new Map()).get(origin)!
  const values = Object.entries(look.values ?? {}).toSorted(([a], [b]) => (a < b ? -1 : 1))
  const key = JSON.stringify([look.size.product, look.size.w, look.size.h, room.w, room.h, widest, values])
  if (known.has(key)) return known.get(key)
  try {
    const found = widthToHold(origin, look, room, widest)
    if (waitingMeshesOf(origin.props).length === 0) known.set(key, found)
    return found
  } catch (error) {
    if (error instanceof CallBudgetError) return undefined
    throw error
  }
}

function placed(
  fold: Doom,
  slide: NodeId,
  claim: Figure,
  content: readonly Item[],
  shape: Shape,
  look: Look,
): readonly TitleNumber[] {
  const variables = variablesOf(look.theme, look.size, look.values)
  const number = (name: string) => Number(variables[name])
  const side = number("layout.margin.side")
  const bodyW = number("layout.region.body.w")
  const gap = number("gap.section")
  const air = number("gap.group")
  const bodyY = number("layout.region.body.y")
  const top = Math.max(bodyY, Math.ceil(shape.title!.bottom) + air)
  const floor = shape.source === null ? bodyY + number("layout.region.body.h") : shape.source.top - air
  const h = Math.min(bodyY + number("layout.region.body.h"), floor) - top
  const value = claim.digits
  const least = leastBox(panelBlock, { value, words: claim.said }, look)
  if (h < (least.h ?? 0)) return []
  const split = bodyW - gap - number("layout.region.headlineNumber.w")
  const widest = bodyW - gap - least.w
  const held = unionOf(content.map(({ rect }) => rect))
  if (held === null) return []
  const blocks = content.filter(({ origin }) => origin !== undefined)
  if (blocks.length > 1) return []
  const chart = blocks[0]
  const sizing = chart === undefined ? undefined : propOf(fold.nodes.get(chart.id as NodeId), "sizing")
  if ((sizing?.minW ?? 0) > widest || (sizing?.minH ?? 0) > h) return []
  const needed = chart?.origin === undefined ? split : heldWidth(chart.origin, look, { w: split, h }, widest)
  if (needed === undefined) return []
  const w = Math.max(needed, sizing?.minW ?? 0)
  const box = whole({ x: side, y: top, w, h })
  const panel = whole({ x: side + w + gap, y: top, w: bodyW - w - gap, h })
  const fits = held.x >= side - 1 && held.x + held.w <= side + w + 1
  const fix =
    chart !== undefined
      ? ({ kind: "box", exhibit: chart.id as NodeId, box, others: content.length - 1 } as const)
      : fits
        ? ({ kind: "put" } as const)
        : ({ kind: "fit", from: whole(held), box } as const)
  return [{ code: "title-number", node: slide, figure: claim.said, value, panel, fix }]
}
