import {
  type Doom,
  type Node,
  type NodeId,
  type Product,
  childrenOf,
  deckProduct,
  descendantsOf,
  propOf,
} from "@airdesign/doom"

import { counts } from "./tree/index.js"

type Size = { readonly w: number; readonly h: number }
type Rect = Size & { readonly x: number; readonly y: number }
type Drawing = {
  readonly node: Node
  readonly box: Rect
  readonly painted: Size
  readonly figure: boolean
  readonly bare: boolean
}

type Page = { readonly body: Size; readonly space: Rect; readonly gap: number }
export type DrawingSmall = { readonly node: NodeId; readonly code: "drawing-small"; readonly says: string }

const facts = counts({
  grow: 1.2,
  empty: 0.5,
  beside: 400,
  labels: 680,
  dimensions: 80,
  long: 1.5,
  paths: 12,
  percent: 100,
})

const leastShare = { deck: 0.6, page: 0.2, motion: 0.6 } as const satisfies Readonly<Record<Product, number>>

const quarterTurn = {
  deck: () => "Its long side runs down a slide that is wider than tall: give it a quarter turn so it runs across",
  page: ({ w, h }: Size) =>
    w > h
      ? "Its long side runs across free space that is taller than wide: give it a quarter turn so it runs down"
      : "Its long side runs down free space that is wider than tall: give it a quarter turn so it runs across",
  motion: () => "Its long side runs down a shot that is wider than tall: give it a quarter turn so it runs across",
} as const satisfies Readonly<Record<Product, (painted: Size) => string>>

const whole = (value: number) => String(Math.round(value))
const areaOf = ({ w, h }: Size) => w * h
const boxed = ({ x, y, w, h }: Rect) => `{ x: ${whole(x)}, y: ${whole(y)}, w: ${whole(w)}, h: ${whole(h)} }`
const centred = (a: Rect, b: Rect) => {
  const [x, y] = [a.x + a.w / 2, a.y + a.h / 2]
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
}

function paintedOf(doom: Doom, block: Node): Size | undefined {
  const model = descendantsOf(doom, block.id).find((node) => propOf(node, "name") === "Model")
  const plot = propOf(model, "plot") as { readonly x?: readonly number[]; readonly y?: readonly number[] } | undefined
  const [x0, x1] = plot?.x ?? []
  const [y0, y1] = plot?.y ?? []
  if (x0 === undefined || x1 === undefined || y0 === undefined || y1 === undefined) return undefined
  return { w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }
}

function drawingOf(doom: Doom, node: Node): Drawing | undefined {
  const box = propOf(node, "box")
  if (box === undefined) return undefined
  const origin = propOf(node, "origin")
  if (origin?.block === "figure") {
    const painted = paintedOf(doom, node)
    const { pins, studio } = origin.props as { readonly pins?: unknown; readonly studio?: { readonly room?: unknown } }
    const bare = (!Array.isArray(pins) || pins.length === 0) && studio?.room !== undefined
    return painted && { node, box, painted, figure: true, bare }
  }
  if (node.type !== "frame" || origin !== undefined) return undefined
  const kids = childrenOf(doom, node.id)
  const drawn = kids.length >= facts.paths && kids.every((kid) => propOf(kid, "geometry")?.kind === "path")
  return drawn ? { node, box, painted: box, figure: false, bare: true } : undefined
}

function unionOf(boxes: readonly Rect[]): Rect {
  const x = Math.min(...boxes.map((box) => box.x))
  const y = Math.min(...boxes.map((box) => box.y))
  const w = Math.max(...boxes.map((box) => box.x + box.w)) - x
  return { x, y, w, h: Math.max(...boxes.map((box) => box.y + box.h)) - y }
}

function roomAround(held: Rect, others: readonly Rect[], { space, gap }: Page): Rect {
  const floor = held.y < space.y ? Number.NEGATIVE_INFINITY : space.y
  let [left, top, right, bottom] = [space.x, floor, space.x + space.w, space.y + space.h]
  for (const box of others) {
    const across = box.x < held.x + held.w && box.x + box.w > held.x
    const level = box.y < held.y + held.h && box.y + box.h > held.y
    if (across && box.y + box.h <= held.y) top = Math.max(top, box.y + box.h + gap)
    else if (across && box.y >= held.y + held.h) bottom = Math.min(bottom, box.y - gap)
    else if (level && box.x + box.w <= held.x) left = Math.max(left, box.x + box.w + gap)
    else if (level && box.x >= held.x + held.w) right = Math.min(right, box.x - gap)
  }
  top = Math.min(top === Number.NEGATIVE_INFINITY ? space.y : top, held.y)
  return { x: left, y: top, w: right - left, h: Math.max(bottom, held.y + held.h) - top }
}

const fit = (size: Size, room: Size) => Math.min(room.w / size.w, room.h / size.h)

function figureGrowth({ box, painted }: Drawing, room: Rect): number {
  const labels = Math.min(box.w - painted.w, facts.labels)
  return fit(painted, { w: room.w - labels, h: room.h - Math.min(box.h - painted.h, facts.dimensions) })
}

const filled = (empty: number) =>
  `It cannot grow in the space around it, so ${whole(empty * facts.percent)}% of that space stays empty. Fill that space: put the plan, a second view or the notes beside it, as \`room-spreads\` does.`

function grown(product: Product, drawings: readonly Drawing[], room: Rect): string | undefined {
  const only = drawings.length === 1 ? drawings[0]! : undefined
  if (only?.figure) {
    if (figureGrowth(only, room) < facts.grow) return undefined
    const { box, painted } = only
    return `Its ${whole(box.w)} by ${whole(box.h)} block leaves the model ${whole(painted.w)} by ${whole(painted.h)}. Set the block's box: ${boxed(room)}, the free space around it.`
  }
  if (only) {
    const along = fit(only.painted, room)
    const turned = fit({ w: only.painted.h, h: only.painted.w }, room)
    const { w, h } = only.painted
    if (Math.max(w, h) >= Math.min(w, h) * facts.long && turned >= facts.grow && turned > along * facts.grow)
      return `${quarterTurn[product](only.painted)}, then draw it again with box: ${boxed(room)}.`
    if (along < facts.grow) return undefined
    return `Draw it again with box: ${boxed(room)}, the free space around it, which it fills at its own shape.`
  }
  const held = unionOf(drawings.map(({ box }) => box))
  const grow = fit(held, room)
  if (grow < facts.grow) return undefined
  return `Scale them together about ${grow.toFixed(1)} times, to fill ${boxed(room)}, the free space around them.`
}

export function drawingSmall(doom: Doom, slide: NodeId, page: Page): readonly DrawingSmall[] {
  const layers = childrenOf(doom, slide).filter((node) => propOf(node, "hidden") !== true)
  const drawings = layers.flatMap((node) => drawingOf(doom, node) ?? [])
  if (drawings.length === 0) return []
  const share = drawings.reduce((sum, { painted }) => sum + areaOf(painted), 0) / areaOf(page.body)
  const product = deckProduct(doom)
  const least = leastShare[product]
  if (share >= least) return []
  const held = unionOf(drawings.map(({ box }) => box))
  const others = layers.flatMap((node) => {
    const box = propOf(node, "box")
    return box === undefined || drawings.some((each) => each.node === node) || centred(box, held) ? [] : [box]
  })
  const room = roomAround(held, others, page)
  const first = drawings[0]!
  const empty = 1 - areaOf(first.painted) / areaOf(room)
  const beside = (room.w - first.painted.w) / 2 >= facts.beside
  const bare = drawings.length === 1 && first.bare && beside && empty >= facts.empty
  const fix = grown(product, drawings, room) ?? (bare ? filled(empty) : undefined)
  if (fix === undefined) return []
  const largest = drawings.toSorted((a, b) => areaOf(b.painted) - areaOf(a.painted))[0]!
  const cover = drawings.length === 1 ? "The drawing covers" : `The ${String(drawings.length)} drawings cover`
  return [
    {
      node: largest.node.id,
      code: "drawing-small",
      says: `${cover} ${whole(share * facts.percent)}% of the slide's body, too small to read at a glance; a slide built on a drawing gives it at least ${whole(least * facts.percent)}%. ${fix}`,
    },
  ]
}
