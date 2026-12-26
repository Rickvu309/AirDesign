import { type Resolved, type ResolvedPaint, sameValue } from "@airdesign/doom"
import type { Region } from "./brush.js"
import type { Found, Spot } from "./stood.js"

const runsOf = ({ text }: Resolved) => text?.lines.flatMap(({ runs }) => runs) ?? []

export const sizeOf = (node: Resolved) => runsOf(node)[0]?.size ?? 1

const shares = { left: 0, center: 0.5, right: 1, justify: 0 }

export function anchorIn(node: Resolved, guide: Resolved): Spot {
  const line = node.text?.lines[0]
  if (line === undefined) return { x: 0, y: 0 }
  const { x, w, ink, align, y, h, baseline } = line
  const left = x + (w - ink) * shares[align]
  const share = shares[guide.text?.lines[0]?.align ?? "left"]
  return { x: left + ink * share - node.box.w / 2, y: y + (baseline ?? h * 0.75) - node.box.h / 2 }
}

export function writtenArea({ text, box }: Resolved): Region {
  const lines = text?.lines ?? []
  if (lines.length === 0) return { x: 0, y: 0, w: box.w, h: box.h }
  const starts = lines.map(({ x, w, ink, align }) => x + (w - ink) * shares[align])
  const [x, y] = [Math.min(...starts), Math.min(...lines.map((line) => line.y))]
  const right = Math.max(...lines.map(({ ink }, at) => starts[at]! + ink))
  return { x, y, w: right - x, h: Math.max(...lines.map((line) => line.y + line.h)) - y }
}

const capitals = 0.7

export function bandsOf({ text }: Resolved): readonly Region[] {
  return (text?.lines ?? []).flatMap(({ x, y, w, h, ink, align, baseline, runs }) => {
    const high = capitals * Math.max(0, ...runs.map(({ size }) => size))
    const band = { x: x + (w - ink) * shares[align], y: y + (baseline ?? h * 0.75) - high, w: ink, h: high }
    return ink > 0 && high > 0 ? [band] : []
  })
}

export function inkOf({ source, now }: Pick<Found, "source" | "now">) {
  const [first, ...others] = runsOf(source)
  return now.ink ?? (others.every(({ color }) => color === first?.color) ? first?.color : undefined)
}

const lookOf = (node: Resolved) => {
  const own = sizeOf(node)
  return node.text?.lines.map(({ runs, align }, _, { length }) => ({
    align: length > 1 ? align : null,
    runs: runs.map(({ text: said, face, size, tracking, underline, strike }) => ({
      said,
      face: face === undefined ? null : [face.family, face.variations],
      size: Math.round((size / own) * 1000),
      tracking: Math.round((tracking / size) * 1000),
      underline,
      strike,
    })),
  }))
}

const plainly = ({ now }: Pick<Found, "now">) =>
  now.text === undefined && now.count === undefined && now.typed >= 1 && now.reveal >= 1

export const sameLook = (was: Pick<Found, "source" | "now">, next: Pick<Found, "source" | "now">) =>
  was.now.weight === next.now.weight &&
  plainly(was) &&
  plainly(next) &&
  sameValue(lookOf(was.source), lookOf(next.source))

export const onlyColor = (paints: readonly ResolvedPaint[]) => {
  const [first] = paints
  return paints.length === 1 && first?.kind === "solid" ? first.color : undefined
}
