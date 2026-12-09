import { BlockPropertyError, type TemplateNode, type TemplateProps, drawBlock } from "../../tree/index.js"
import { type Flat, project, viewOf } from "./camera.js"
import { type Piece, type Tally, isRound, overlapOnScreen, paintOrder, planesOf, pointsOf } from "./depth.js"
import { interlocked } from "./overlap.js"
import { coreOf } from "./contact.js"
import { quoted, sinkSays, sizesOf } from "./rest.js"
import { sharedVolume } from "./volume.js"
import { type Faces, type Mark, type Stroke, facesOf, knurlOf, marksOf } from "./faces.js"
import { type Prism, holds, offsetsOf, prismsOf } from "./prisms.js"
import { type Round, roundsOf } from "./round.js"
import { roundFaces } from "./shade.js"
import { figureCaps, figureFacts as f } from "./facts.js"
import type { Detail, Scene, Tone } from "./scene.js"

type Fill = Exclude<NonNullable<TemplateProps["fills"]>[number], string>
type Color = { readonly var: "text" | "text2" | "accent1" | "background"; readonly tint?: number }
export type Alias = `{${string}}`
type Look = { readonly fills: readonly Fill[]; readonly strokes: readonly Fill[]; readonly weight: Alias }
type Drawn = { readonly name: string; readonly look: Look; readonly rings: readonly Stroke[] }
export type FigureRoom = {
  readonly w: number
  readonly h: number
  readonly fill?: boolean
  readonly pad: number
  readonly shade: readonly Alias[]
  readonly shares?: readonly number[]
  readonly lift?: { readonly top: number; readonly shade: readonly number[] }
  readonly litBody: number
  readonly litShade: readonly number[]
  readonly marks: { readonly tail: number; readonly dot: number }
}

const edge = 1
const hairline: Alias = "{stroke.hairline}"
const solid = (color: Color, opacity?: Alias): Fill =>
  opacity === undefined ? { kind: "solid", color } : { kind: "solid", color, opacity }
const toneLine: Readonly<Record<Tone, Fill>> = {
  base: solid({ var: "text2" }, "{opacity.650}"),
  structure: solid({ var: "text2" }),
  subject: solid({ var: "text" }),
  lit: solid({ var: "accent1" }),
}
const crease = solid({ var: "text2" }, "{opacity.400}")
const filled = (fill: Fill): Look => ({ fills: [fill], strokes: [], weight: hairline })
const lined = (stroke: Fill, weight: Alias = hairline): Look => ({ fills: [], strokes: [stroke], weight })

function solidPieces(
  prism: { readonly name: string; readonly tone: Tone },
  faces: Faces,
  room: FigureRoom,
): readonly Drawn[] {
  const lit = prism.tone === "lit"
  const { lift } = room
  const ground = (tint: number | undefined) =>
    solid(tint === undefined ? { var: "background" } : { var: "background", tint })
  const body = lit ? solid({ var: "accent1", tint: room.litBody }) : ground(lift?.top)
  const pieces: Drawn[] = [{ name: prism.name, look: filled(body), rings: [faces.hull] }]
  const stacked = (shade: number): Fill => {
    const shares = room.shares
    if (faces.nested !== true || shares === undefined) return solid({ var: "text" }, room.shade[shade]!)
    const above = shares[shade + 1] ?? 0
    return { kind: "solid", color: { var: "text" }, opacity: 1 - (1 - shares[shade]!) / (1 - above) }
  }
  const order = faces.shades.map((_, shade) => shade)
  for (const shade of faces.nested === true ? order.reverse() : order) {
    const rings = faces.shades[shade]!
    if (rings.length === 0) continue
    const fill = lit
      ? solid({ var: "accent1", tint: room.litShade[shade]! })
      : lift === undefined
        ? stacked(shade)
        : ground(lift.shade[shade]!)
    pieces.push({ name: `${prism.name} shade`, look: filled(fill), rings })
  }
  if (faces.creases.length > 0) pieces.push({ name: `${prism.name} crease`, look: lined(crease), rings: faces.creases })
  pieces.push({
    name: `${prism.name} edge`,
    look: lined(toneLine[prism.tone], lit ? "{stroke.thin}" : hairline),
    rings: faces.outline,
  })
  return pieces
}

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

function layersOf(piece: Drawn, place: (point: Flat) => Flat, height: number, tally: Tally): readonly TemplateNode[] {
  const rings = piece.rings.map((ring) => {
    const placed = { ...ring, points: ring.points.map(place) }
    tally.work += placed.points.length * f.pointWork
    return { start: placed.points[0]!, closed: ring.closed, commands: commandsOf(placed) }
  })
  const groups: (typeof rings)[] = [[]]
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

function detailPieces(
  detail: Detail,
  host: Prism,
  hosts: readonly Prism[],
  by: readonly [number, number, number],
  view: ReturnType<typeof viewOf>,
  room: FigureRoom,
) {
  const name = hosts.indexOf(host) === 0 ? detail.name : `${detail.name} on ${host.name}`
  const stroke = lined(toneLine[detail.tone], detail.kind === "needle" ? "{stroke.thin}" : hairline)
  if (detail.kind === "knurl") return [{ name, look: stroke, rings: knurlOf(host, detail.count, view) }]
  const owner = (mark: Mark) => hosts.find((each) => holds(each, mark.anchor)) ?? hosts.at(-1)!
  const flat = (marks: readonly Mark[]) =>
    marks
      .filter((mark) => owner(mark) === host)
      .map(({ points, closed, curved }) => ({
        points: points.map((point) => project(point, view)),
        closed,
        ...(curved === undefined ? {} : { curved }),
      }))
  const { lines, spots } = marksOf(detail, by, room.marks)
  return [
    { name, look: stroke, rings: flat(lines) },
    { name, look: filled(toneLine[detail.tone]), rings: flat(spots) },
  ]
}

function runsOf(ordered: readonly Piece[], view: ReturnType<typeof viewOf>) {
  const runs: Piece[][] = []
  for (const piece of ordered) {
    const run = runs.at(-1)
    const head = run?.[0]
    const joins =
      run !== undefined &&
      head !== undefined &&
      isRound(piece) &&
      isRound(head) &&
      piece.pipe &&
      head.pipe &&
      piece.part === head.part &&
      (run as Round[]).some((each) => each.stations.some((station) => piece.stations.includes(station))) &&
      (run as Round[]).every(
        (each) =>
          each.stations.some((station) => piece.stations.includes(station)) || !overlapOnScreen(each, piece, view),
      )
    if (joins) run.push(piece)
    else runs.push([piece])
  }
  return runs
}

function loftOf(run: readonly Round[]) {
  const sorted = [...run].sort((a, b) => a.stations[0]!.s - b.stations[0]!.s)
  return {
    stations: [sorted[0]!.stations[0]!, ...sorted.map((each) => each.stations.at(-1)!)],
    ends: [sorted[0]!.ends[0], sorted.at(-1)!.ends[1]] as const,
    pipe: true,
  }
}

export function paintFigure(scene: Scene, room: FigureRoom, tally: Tally = { work: 0, limit: figureCaps.steps }) {
  const { pad } = room
  const prisms = prismsOf(scene)
  const rounds = roundsOf(scene, offsetsOf(scene), figureCaps.pieces - prisms.length)
  if (rounds === undefined)
    throw new BlockPropertyError(
      "parts",
      `figure: these parts make more than ${String(figureCaps.pieces)} solid pieces, the most a figure draws: use shorter profiles, fewer bends or fewer parts`,
    )
  const slow = () =>
    new BlockPropertyError(
      "parts",
      "figure: this figure takes too long to draw: use fewer parts, or fewer round parts and details",
    )
  const crossing = interlocked(prisms, tally)
  if (crossing !== undefined) {
    const cores = prisms.map(coreOf)
    const sunk = sinkSays(scene, cores, crossing, sizesOf(cores), tally)
    throw new BlockPropertyError(
      "parts",
      `figure: ${
        sunk ??
        `${quoted(crossing.map((at) => prisms[at]!.name))} pass through each other. Parts meet flush, tangent or rim on surface: move one so they only touch, and write a shaft through a housing as the pieces that show, each ending on the housing's face`
      }`,
    )
  }
  const shared = sharedVolume([...prisms, ...rounds], tally)
  if (shared === "slow") throw slow()
  if (shared !== undefined) {
    throw new BlockPropertyError(
      "parts",
      `figure: ${shared[0] === shared[1] ? `"${shared[0]}" passes through itself` : `${quoted(shared)} pass through each other`}. Parts meet flush, tangent or rim on surface: move one so they only touch, and write a shaft through a housing as the pieces that show, each ending on the housing's face`,
    )
  }
  const view = viewOf(scene.camera)
  const { pieces, order, cycles, stuck, tangled, slow: late } = paintOrder([...prisms, ...rounds], view, tally)
  if (late === true) throw slow()
  if (stuck !== undefined)
    throw new BlockPropertyError(
      "parts",
      `figure: ${quoted(stuck)} wrap around each other too often to put in depth order in time: split one of them into two parts where it crosses the others, or move them apart`,
    )
  if (tangled !== undefined)
    throw new BlockPropertyError(
      "parts",
      `figure: at this camera ${quoted(tangled)} each cover the next in a ring, so no order draws them right: split one of them into two parts where it crosses another, or move them apart`,
    )
  const offset = offsetsOf(scene)
  const details = scene.parts.filter((part): part is Detail => "on" in part)
  const ordered = order.map((at) => pieces[at]!)
  const pieceList = runsOf(ordered, view).flatMap((run) => {
    const prism = run[0]!
    if (tally.work > tally.limit) throw slow()
    if (isRound(prism))
      return solidPieces(prism, roundFaces(prism.pipe ? loftOf(run as Round[]) : prism, view, tally), room).filter(
        ({ rings }) => rings.length > 0,
      )
    const hosts = pieces.filter((each) => each.part === prism.part).filter((each): each is Prism => !isRound(each))
    const on = details.filter((detail) => detail.on === prism.part.name)
    return [
      ...solidPieces(prism, facesOf(prism, view), room),
      ...on.flatMap((detail) => detailPieces(detail, prism, hosts, offset(detail.group), view, room)),
    ].filter(({ rings }) => rings.length > 0)
  })
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { rings } of pieceList)
    for (const { points } of rings)
      for (const [x, y] of points)
        [minX, minY, maxX, maxY] = [Math.min(minX, x), Math.min(minY, y), Math.max(maxX, x), Math.max(maxY, y)]
  const scale = Math.min(
    (room.w - 2 * pad) / Math.max(maxX - minX, f.slack),
    (room.h - 2 * pad) / Math.max(maxY - minY, f.slack),
  )
  const [drawnW, drawnH] = [(maxX - minX) * scale + 2 * pad, (maxY - minY) * scale + 2 * pad]
  const [w, h] = room.fill === true ? [room.w, room.h] : [drawnW, drawnH]
  const [left, top] = [(w - drawnW) / 2 + pad, (h - drawnH) / 2 + pad]
  const place = ([x, y]: Flat): Flat => [(x - minX) * scale + left, (y - minY) * scale + top]
  const layers = pieceList.flatMap((piece) => {
    if (tally.work > tally.limit) throw slow()
    return layersOf(piece, place, h, tally)
  })
  if (tally.work > tally.limit) throw slow()
  const seen = new Map<string, number>()
  const named = layers.map((layer) => {
    const count = (seen.get(layer.name) ?? 0) + 1
    seen.set(layer.name, count)
    return count === 1 ? layer : { ...layer, name: `${layer.name} (${String(count)})` }
  })
  const solids = ordered.map((piece) => ({
    name: piece.name,
    part: piece.part.name,
    planes: planesOf(piece),
    points: pointsOf(piece),
    ...(isRound(piece) ? {} : { footprint: piece.footprint, z0: piece.z0, z1: piece.z1 }),
  }))
  return { w, h, layers: named, cycles, solids, work: tally.work, fits: layers.length <= figureCaps.layers }
}
