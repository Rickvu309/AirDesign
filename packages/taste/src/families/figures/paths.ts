import { type TemplateNode, drawBlock } from "../../tree/index.js"
import type { Flat } from "./camera.js"
import type { Tally } from "./depth.js"
import type { Stroke } from "./faces.js"
import { figureFacts as f } from "./facts.js"
import type { Look } from "./paint.js"

const edge = 1

const figure = (value: number) => {
  const text = String(Math.round(value * f.rounding) / f.rounding)
  return text.startsWith("0.") ? text.slice(1) : text
}

type Command = { readonly to: Flat; readonly via?: readonly [Flat, Flat] }

const minus = (a: Flat, b: Flat): Flat => [a[0] - b[0], a[1] - b[1]]

function commandsOf({ points, closed, curved }: Stroke): readonly Command[] {
  const count = points.length
  const segments = closed ? count : count - 1
  const arc = (at: number) => (closed || (at >= 0 && at < segments)) && curved?.[(at + count) % count] === true
  const has = (at: number) => closed || (at >= 0 && at < segments)
  const point = (at: number) => points[(at + count) % count]!
  const tangent = (at: number, from: number): Flat => {
    const chord = minus(point(from + 1), point(from))
    const toward = from === at ? 1 : -1
    if (arc(at - 1) && arc(at)) {
      const [x, y] = minus(point(at + 1), point(at - 1))
      return [x / 2, y / 2]
    }
    const other = from === at ? at - 1 : at
    if (has(other)) {
      const [dx, dy] = minus(point(other + 1), point(other))
      const [length, span] = [Math.hypot(dx, dy), Math.hypot(...chord)]
      if (length > 0 && span > 0 && (dx * chord[0] + dy * chord[1]) / (length * span) > f.tangentLine)
        return [(dx / length) * span, (dy / length) * span]
    }
    if (!arc(from + toward)) return chord
    const [first, second] = [minus(point(at + toward), point(at)), minus(point(at + 2 * toward), point(at + toward))]
    const bend = minus(first, second)
    return [(first[0] + bend[0] / 2) * toward, (first[1] + bend[1] / 2) * toward]
  }
  return Array.from({ length: segments }, (_, at): Command => {
    const [from, to] = [point(at), point(at + 1)]
    if (!arc(at)) return { to }
    const [t0, t1] = [tangent(at, at), tangent(at + 1, at)]
    return {
      to,
      via: [
        [from[0] + t0[0] / f.triple, from[1] + t0[1] / f.triple],
        [to[0] - t1[0] / f.triple, to[1] - t1[1] / f.triple],
      ],
    }
  })
}

export type FigurePath = { readonly start: Flat; readonly closed: boolean; readonly commands: readonly Command[] }
export type FigurePiece = { readonly name: string; readonly look: Look; readonly paths: readonly FigurePath[] }

export function placedOf(
  piece: { readonly name: string; readonly look: Look; readonly rings: readonly Stroke[] },
  place: (point: Flat) => Flat,
  tally: Tally,
  rough: boolean,
): FigurePiece {
  const paths = piece.rings.map((ring) => {
    const placed = { ...ring, points: ring.points.map(place) }
    tally.work += placed.points.length * f.pointWork
    const commands = rough ? placed.points.slice(1).map((to) => ({ to })) : commandsOf(placed)
    return { start: placed.points[0]!, closed: ring.closed, commands }
  })
  return { name: piece.name, look: piece.look, paths }
}

export function layersOf(piece: FigurePiece, height: number): readonly TemplateNode[] {
  const rings = piece.paths
  const groups: (typeof rings)[number][][] = [[]]
  let length = 0
  for (const ring of rings) {
    const cost = ring.commands.reduce((sum, { via }) => sum + (via === undefined ? 1 : f.triple), 1) * f.pointChars + 2
    if (length + cost > f.pathLimit - f.pathMargin && groups.at(-1)!.length > 0) {
      groups.push([])
      length = 0
    }
    groups.at(-1)!.push(ring)
    length += cost
  }
  return groups.map((group, at) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const { start, commands } of group)
      for (const [x, y] of [start, ...commands.flatMap(({ to, via }) => [to, ...(via ?? [])])])
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
    ;[x0, y0] = [x0 - edge, y0 - edge]
    const [w, h] = [x1 + edge - x0, y1 + edge - y0]
    const at2 = ([x, y]: Flat) => `${figure((x - x0) / w)} ${figure((y - y0) / h)}`
    const d = group
      .map(
        ({ start, closed, commands }) =>
          `M${at2(start)}` +
          commands
            .map(({ to, via }) => (via === undefined ? `L${at2(to)}` : `C${at2(via[0])} ${at2(via[1])} ${at2(to)}`))
            .join("") +
          (closed ? "Z" : ""),
      )
      .join("")
    return drawBlock({
      type: "shape",
      name: at === 0 ? piece.name : `${piece.name} ${String(at + 1)}`,
      props: {
        geometry: { kind: "path", d },
        plot: { x: [x0, x0 + w] as const, y: [height - y0 - h, height - y0] as const },
        fills: piece.look.fills,
        strokes: piece.look.strokes,
        stroke: { weight: piece.look.weight, align: "center", dash: "solid" },
      },
    })
  })
}
