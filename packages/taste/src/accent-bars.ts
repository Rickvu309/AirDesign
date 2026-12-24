import type { Hex, NodeId, Resolved, ResolvedPaint, Theme } from "@airdesign/doom"

export type AccentBar = {
  readonly node: NodeId
  readonly code: "accent-bar"
  readonly side: "top" | "left"
  readonly thickness: number
  readonly mark: "bar" | "stroke"
  readonly on: "slide" | "card" | "title" | "figure" | "quote" | "words"
  readonly coloured: boolean
  readonly certain: boolean
}

const thinnest = 16
const nearest = 48
const container = 4
const slack = 2
const lining = 0.8
const filling = 0.95
const short = 0.5
const reach = 1.5
const dash = 120

type Side = "top" | "left"
type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Mark = { readonly side: Side; readonly thickness: number; readonly box: Rect }
type Cousin = { readonly mark: Mark; readonly frame: Rect; readonly owner: Resolved }
type Sibling = {
  readonly box: Rect
  readonly mark: boolean
  readonly lines: number
  readonly size: number
  readonly opening: string
}

const axes = (side: Side) => (side === "top" ? (["y", "h", "x", "w"] as const) : (["x", "w", "y", "h"] as const))

const channels = (hex: Hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16))

const accentHexes = (theme: Theme) =>
  new Set(
    (["accent1", "accent2", "accent3", "accent4", "accent5", "accent6"] as const).map((name) =>
      theme.colors[name].toLowerCase(),
    ),
  )

function saturated(hex: Hex, accents: ReadonlySet<string>): boolean {
  if (accents.has(hex.toLowerCase())) return true
  const [r, g, b] = channels(hex)
  return Math.max(r!, g!, b!) - Math.min(r!, g!, b!) >= 48
}

const colours = (paint: ResolvedPaint): readonly Hex[] =>
  paint.opacity <= 0
    ? []
    : paint.kind === "solid"
      ? [paint.color]
      : paint.kind === "gradient"
        ? paint.stops.flatMap(({ color, opacity = 1 }) => (opacity <= 0 ? [] : [color]))
        : []

const paintsOf = (layer: Resolved) => [...layer.fills, ...layer.strokes]

const pictured = (layer: Resolved) =>
  paintsOf(layer).some((paint) => paint.kind !== "solid" && paint.kind !== "gradient")

const wordsOf = (layer: Resolved): string =>
  (layer.text?.lines.flatMap((line) => line.runs.map((run) => run.text)).join("") ?? "") +
  layer.children.map(wordsOf).join("")

const linesIn = (layer: Resolved): number =>
  (layer.text?.lines.filter((line) => line.runs.length > 0).length ?? 0) +
  layer.children.reduce((sum, child) => sum + linesIn(child), 0)

const largest = (layer: Resolved): number =>
  Math.max(
    0,
    ...(layer.text?.lines.flatMap((line) => line.runs.map((run) => run.size)) ?? []),
    ...layer.children.map(largest),
  )

const hasContent = (layer: Resolved) =>
  layer.children.length > 0 ||
  wordsOf(layer).trim() !== "" ||
  layer.fills.length > 0 ||
  layer.strokes.length > 0 ||
  layer.geometry !== null

function upright({ x, y, w, h, rotation }: Resolved["box"]): Rect | undefined {
  const turn = ((Math.round(rotation) % 180) + 180) % 180
  if (Math.abs(rotation - Math.round(rotation)) > 0.5 || (turn !== 0 && turn !== 90)) return undefined
  return turn === 0 ? { x, y, w, h } : { x: x + w / 2 - h / 2, y: y + h / 2 - w / 2, w: h, h: w }
}

function markOf(layer: Resolved): Mark | undefined {
  if (layer.children.length > 0 || (layer.text !== null && layer.text.lines.length > 0) || pictured(layer))
    return undefined
  const geometry = layer.geometry
  const box = upright(layer.box)
  if (box === undefined) return undefined
  const { x, y, w, h } = box
  if (geometry?.kind === "line") {
    if (geometry.route !== "straight" || geometry.arrows.some((arrow) => arrow !== "none")) return undefined
    const weight = layer.stroke?.weight ?? 0
    const across = Math.abs(geometry.to.y - geometry.from.y) <= 1
    const down = Math.abs(geometry.to.x - geometry.from.x) <= 1
    if (!across && !down) return undefined
    return across
      ? { side: "top", thickness: weight, box: { x, y: y + h / 2 - weight / 2, w, h: weight } }
      : { side: "left", thickness: weight, box: { x: x + w / 2 - weight / 2, y, w: weight, h } }
  }
  if (geometry !== null && geometry.kind !== "rect") return undefined
  return w >= h ? { side: "top", thickness: h, box } : { side: "left", thickness: w, box }
}

const overlaps = (from: number, size: number, start: number, length: number) =>
  Math.min(from + size, start + length) - Math.max(from, start) > 0

const opensQuote = (words: string) => /^\s*["“”„«»‘’'‚「『]/u.test(words)
const figure = (words: string) => /^\s*[-+−]?[$€£¥]?\d[\d.,\s]*(?:[%xX]\s*)?(?:[a-zA-Z]{1,3}\s*)?$/u.test(words)

type Look = { readonly accents: ReadonlySet<string>; readonly heading: number; readonly slide: Rect }

type Placed = { readonly layer: Resolved; readonly at: { readonly x: number; readonly y: number } }

function edgeOf(mark: Mark, frame: Rect, at: { readonly x: number; readonly y: number }, room: Rect) {
  const [lead, , span, length] = axes(mark.side)
  const start = { x: at.x + mark.box.x, y: at.y + mark.box.y }
  const corner = (origin: { readonly x: number; readonly y: number }) =>
    Math.abs(start[lead] - origin[lead]) <= slack && Math.abs(start[span] - origin[span]) <= slack
  return {
    card: corner({ x: at.x, y: at.y }) && mark.box[length] >= filling * frame[length],
    slide: start[lead] - room[lead] <= slack && mark.box[length] >= lining * room[length],
  }
}

function beside(mark: Mark, others: readonly Sibling[]) {
  const [lead, thick, span, length] = axes(mark.side)
  const { box } = mark
  const across = others.filter((other) => overlaps(box[span], box[length], other.box[span], other.box[length]))
  const crossed = across.some((other) => overlaps(box[lead], box[thick], other.box[lead], other.box[thick]))
  const before = across.some((other) => other.box[lead] + other.box[thick] <= box[lead] + 1)
  const [next] = across
    .filter(
      (other) =>
        other.lines > 0 &&
        other.box[lead] >= box[lead] + box[thick] - 1 &&
        other.box[lead] - (box[lead] + box[thick]) <= nearest,
    )
    .toSorted((one, two) => one.box[lead] - two.box[lead])
  const crossedByMark = across.some(
    (other) => other.mark && overlaps(box[lead], box[thick], other.box[lead], other.box[thick]),
  )
  return { crossed, before, next, crossedByMark }
}

function judged(
  mark: Mark,
  coloured: boolean,
  parent: Resolved,
  at: { readonly x: number; readonly y: number },
  others: readonly Sibling[],
  series: boolean,
  look: Look,
): Pick<AccentBar, "on" | "certain"> | undefined {
  const [, , span, length] = axes(mark.side)
  const { box } = mark
  const frame = { ...parent.box, x: 0, y: 0 }
  const edge = edgeOf(mark, frame, at, look.slide)
  const { crossed, before, next, crossedByMark } = beside(mark, others)
  const card = parent.fills.length > 0 || parent.strokes.length > 0
  if (coloured && !crossedByMark && edge.slide) return { on: "slide", certain: true }
  if (coloured && !crossedByMark && card && edge.card && others.some(({ lines }) => lines > 0))
    return { on: "card", certain: true }
  if (series || crossed || before || next === undefined) return undefined
  const aligned = Math.abs(box[span] - next.box[span]) <= slack * 4
  const mark2 = others.some((other) => other.mark)
  if (mark.side === "left" && next.lines >= 2 && aligned && !mark2) {
    const runs = box[length] >= lining * next.box[length] && box[length] <= reach * next.box[length]
    if (runs && opensQuote(next.opening)) return { on: "quote", certain: true }
    if (runs) return { on: "words", certain: false }
  }
  if (!coloured || !aligned) return undefined
  const sized =
    mark.side === "top"
      ? box[length] <= Math.min(dash, short * next.box[length])
      : box[length] >= short * next.box[length]
  if (!sized) return undefined
  if (next.size >= look.heading) return { on: figure(next.opening) ? "figure" : "title", certain: true }
  return { on: "words", certain: false }
}

function strokeBar(child: Resolved, look: Look): AccentBar | undefined {
  const sides = child.stroke?.sides
  if (sides === undefined) return undefined
  const drawn = (["t", "r", "b", "l"] as const).filter((side) => (sides[side] ?? 0) > 0)
  const [only] = drawn
  if (drawn.length !== 1 || (only !== "t" && only !== "l")) return undefined
  const thickness = sides[only] ?? 0
  const painted = child.strokes.flatMap(colours)
  if (painted.length === 0 || thickness > thinnest) return undefined
  const coloured = painted.some((hex) => saturated(hex, look.accents))
  const words = wordsOf(child)
  if (words.trim() === "") return undefined
  const lines = linesIn(child)
  const side = only === "t" ? "top" : "left"
  const card = child.fills.length > 0
  const quote = side === "left" && lines >= 2 && opensQuote(words)
  if (!coloured && side === "top") return undefined
  if (!coloured && !quote && lines < 2) return undefined
  const on = quote ? "quote" : card ? "card" : "words"
  return {
    node: child.id as NodeId,
    code: "accent-bar",
    side,
    thickness,
    mark: "stroke",
    on,
    coloured,
    certain: coloured || quote,
  }
}

const sameRow = (one: Mark, other: Mark) => {
  const [lead, , , length] = axes(one.side)
  return (
    one.side === "top" &&
    Math.abs(one.thickness - other.thickness) <= 1 &&
    Math.abs(one.box[lead] - other.box[lead]) <= slack &&
    Math.abs(one.box[length] - other.box[length]) > slack
  )
}

function tally(values: readonly number[]) {
  const counts = new Map<number, number>()
  for (const value of values) counts.set(Math.round(value), (counts.get(Math.round(value)) ?? 0) + 1)
  return (value: number) => [-1, 0, 1].reduce((sum, step) => sum + (counts.get(Math.round(value) + step) ?? 0), 0)
}

const shownIn = (parent: Resolved) => parent.children.filter((child) => child.opacity > 0 && hasContent(child))

const alike = (one: Rect, other: Rect) => Math.abs(one.w - other.w) <= slack && Math.abs(one.h - other.h) <= slack

function walk({ layer: parent, at }: Placed, cousins: readonly Cousin[], look: Look, found: AccentBar[]): void {
  const shown = shownIn(parent)
  const marks = new Map(shown.map((child) => [child, markOf(child)]))
  const drawn = [...marks.values()].flatMap((mark) => mark ?? [])
  const widths = tally(drawn.map(({ box }) => box.w))
  const heights = tally(drawn.map(({ box }) => box.h))
  const siblings = new Map(
    shown.map((child) => [
      child,
      {
        box: upright(child.box) ?? child.box,
        mark: marks.get(child) !== undefined,
        lines: linesIn(child),
        size: largest(child),
        opening: wordsOf(child),
      } satisfies Sibling,
    ]),
  )
  for (const child of shown) {
    const stroked = strokeBar(child, look)
    if (stroked !== undefined) found.push(stroked)
    const mark = marks.get(child)
    if (mark === undefined) continue
    const { side, thickness, box } = mark
    const length = side === "top" ? box.w : box.h
    const room = side === "top" ? parent.box.h : parent.box.w
    if (thickness <= 0 || thickness > thinnest || length < Math.max(24, 3 * thickness) || room < container * thickness)
      continue
    const painted = paintsOf(child).flatMap(colours)
    if (painted.length === 0) continue
    const coloured = painted.some((hex) => saturated(hex, look.accents))
    const others = shown.filter((other) => other !== child).map((other) => siblings.get(other)!)
    const series =
      widths(box.w) > 1 ||
      heights(box.h) > 1 ||
      cousins.some((other) => other.owner !== parent && alike(other.frame, parent.box) && sameRow(mark, other.mark))
    const verdict = judged(mark, coloured, parent, at, others, series, look)
    if (verdict !== undefined)
      found.push({ node: child.id as NodeId, code: "accent-bar", side, thickness, mark: "bar", coloured, ...verdict })
  }
  const rows = shown.flatMap((owner) =>
    owner.children.flatMap((each) => {
      const mark = markOf(each)
      return mark?.side === "top" ? [{ mark, frame: owner.box, owner }] : []
    }),
  )
  for (const child of shown)
    walk({ layer: child, at: { x: at.x + child.box.x, y: at.y + child.box.y } }, rows, look, found)
}

export function accentBars(
  layers: readonly Resolved[],
  theme: Theme,
  slide: { readonly w: number; readonly h: number },
): readonly AccentBar[] {
  const found: AccentBar[] = []
  const root: Resolved = {
    id: "",
    type: "frame",
    box: { x: 0, y: 0, w: slide.w, h: slide.h, rotation: 0, flipH: false, flipV: false },
    opacity: 1,
    fills: [],
    strokes: [],
    stroke: null,
    radius: [0, 0, 0, 0],
    effects: [],
    geometry: null,
    text: null,
    clip: false,
    mask: false,
    children: layers,
  }
  walk(
    { layer: root, at: { x: 0, y: 0 } },
    [],
    {
      accents: accentHexes(theme),
      heading: theme.textStyles.heading.size,
      slide: { x: 0, y: 0, w: slide.w, h: slide.h },
    },
    found,
  )
  return found
}
