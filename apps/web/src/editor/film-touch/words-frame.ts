import * as doom from "@airdesign/doom"
import { apply, geometryOf, invert, type Placed, type Point, type SlideGeometry } from "@/editing/slide-geometry"

type Spoken = ReadonlyMap<doom.NodeId, doom.Resolved["text"]>
type Sides = { readonly w: boolean; readonly h: boolean }

const room = 2
const slack = { left: 0, justify: 0, center: 0.5, right: 1 } as const
const both: Sides = { w: true, h: true }
const silent: Spoken = new Map()

const isBare = ({ fills, strokes, geometry }: doom.Resolved) =>
  fills.length === 0 && strokes.length === 0 && geometry?.kind !== "line"

function wordsIn({ node }: Placed, spoken: Spoken) {
  const now = spoken.get(node.id as doom.NodeId)
  const lines = (now === undefined ? node.text : now)?.lines ?? []
  const [first] = lines
  if (first === undefined || !isBare(node) || lines.every(({ ink }) => ink <= 0)) return null
  const lefts = lines.map((line) => line.x + Math.max(0, line.w - line.ink) * slack[line.align])
  const from = Math.min(...lines.map((line, at) => Math.min(line.label?.x ?? Infinity, lefts[at]!)))
  const top = Math.min(...lines.map(({ y }) => y))
  const w = Math.ceil(Math.max(...lines.map(({ ink }, at) => lefts[at]! + ink)) - from) + room
  const h = Math.ceil(Math.max(...lines.map((line) => line.y + line.h)) - top)
  return { left: from - room * slack[first.align], top, w, h }
}

function aroundWords(placed: Placed, spoken: Spoken, sides = both): Placed {
  const { box } = placed.node
  const words = wordsIn(placed, spoken)
  if (words === null || (!spoken.has(placed.id) && words.w >= box.w && words.h >= box.h)) return placed
  const [left, w] = sides.w ? [words.left, words.w] : [0, box.w]
  const [top, h] = sides.h ? [words.top, words.h] : [0, box.h]
  const matrix = doom.multiplyMatrix(placed.matrix, [1, 0, 0, 1, left, top])
  const corners = [
    apply(matrix, { x: 0, y: 0 }),
    apply(matrix, { x: w, y: 0 }),
    apply(matrix, { x: w, y: h }),
    apply(matrix, { x: 0, y: h }),
  ] as const
  const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)]
  return {
    ...placed,
    node: { ...placed.node, box: { ...box, w, h } },
    matrix,
    corners,
    bounds: { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) },
    whole: placed,
  }
}

export function spokenIn(
  geometry: SlideGeometry,
  { said, view }: { readonly said: ReadonlyMap<string, unknown>; readonly view: doom.Doom },
  slide: doom.NodeId,
  measure: doom.Measure,
): Spoken {
  if (said.size === 0) return silent
  const ids = [...said.keys()] as doom.NodeId[]
  const writes = ids.flatMap((node): doom.Write[] => {
    const text = doom.propOf(view.nodes.get(node), "text")
    return text === undefined ? [] : [{ node, prop: "text", value: { ...text, wrap: "none" } }]
  })
  const unbroken = doom.viewOf(view, [{ once: "unbroken", author: { kind: "person", id: "words" }, writes }])
  const { byId } = geometryOf(doom.resolveSlide(unbroken, slide, measure))
  return new Map(
    ids.map((id): readonly [doom.NodeId, doom.Resolved["text"]] => {
      const [line, ...others] = geometry.byId.get(id)?.node.text?.lines ?? []
      const ink = byId.get(id)?.node.text?.lines[0]?.ink
      if (line === undefined || others.length > 0 || ink === undefined) return [id, null]
      return [id, { lines: [{ ...line, x: line.x + (line.w - ink) * slack[line.align], w: ink, ink }] }]
    }),
  )
}

export function wordsFramed(
  geometry: SlideGeometry,
  spoken: Spoken,
  sidesOf: (id: doom.NodeId) => Sides = () => both,
): SlideGeometry {
  const byId = new Map<doom.NodeId, Placed>()
  const framed = (placed: Placed): Placed => {
    const children = placed.children.map(framed)
    const next = { ...aroundWords(placed, spoken, sidesOf(placed.id)), children }
    byId.set(placed.id, next)
    return next
  }
  const roots = geometry.roots.map(framed)
  for (const [id, placed] of geometry.byId) if (!byId.has(id)) byId.set(id, aroundWords(placed, spoken, sidesOf(id)))
  return { roots, byId, again: (next) => wordsFramed(next, spoken, sidesOf) }
}

export function besideWords(placed: Placed, spoken: Spoken, at: Point, reach: number): boolean {
  const { matrix, node, whole } = aroundWords(placed, spoken)
  if (whole === undefined) return false
  const { x, y } = apply(invert(matrix), at)
  return x < -reach || y < -reach || x > node.box.w + reach || y > node.box.h + reach
}
