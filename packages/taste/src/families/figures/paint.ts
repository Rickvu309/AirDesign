import { BlockPropertyError, type TemplateProps, quote } from "../../tree/index.js"
import { type Flat, project, viewOf } from "./camera.js"
import { type FigurePiece, layersOf, placedOf } from "./paths.js"
import { type Piece, type Tally, isRound, overlapOnScreen, paintOrder, planesOf, pointsOf } from "./depth.js"
import { interlocked } from "./overlap.js"
import { coreOf } from "./contact.js"
import { quoted, sinkSays, sizesOf } from "./rest.js"
import { sharedVolume } from "./volume.js"
import { type Faces, type Mark, type Stroke, facesOf, knurlOf, marksOf } from "./faces.js"
import { type Prism, holds, offsetsOf, prismsOf } from "./prisms.js"
import { type Round, roundsOf } from "./round.js"
import { contactShadows } from "./shadows.js"
import { roundFaces } from "./shade.js"
import { figureCaps, figureFacts as f } from "./facts.js"
import { type Callout, type Labels, arrange, shownPoint } from "./callouts.js"
import type { Detail, Part, Scene, Tone } from "./scene.js"
import { type Arrow, arrowShape, hostOf } from "./arrows.js"

type Fill = Exclude<NonNullable<TemplateProps["fills"]>[number], string>
type Color = { readonly var: "text" | "text2" | "accent1" | "background"; readonly tint?: number }
type Alias = `{${string}}`
export type Look = { readonly fills: readonly Fill[]; readonly strokes: readonly Fill[]; readonly weight: Alias }
type Drawn = {
  readonly name: string
  readonly look: Look
  readonly rings: readonly Stroke[]
  readonly hull?: string
  readonly shape?: readonly Flat[]
  readonly clear?: true
  readonly anchor?: Flat
}
type FigureRoom = {
  readonly w: number
  readonly h: number
  readonly pad: number
  readonly shade: readonly Alias[]
  readonly shares?: readonly number[]
  readonly lift?: { readonly top: number; readonly shade: readonly number[] }
  readonly finish: Readonly<Record<"base" | "structure" | "subject", number>>
  readonly shadowReach: number
  readonly litBody: number
  readonly litShade: readonly number[]
  readonly marks: { readonly tail: number; readonly dot: number }
  readonly labels?: Labels
}

const hairline: Alias = "{stroke.hairline}"
const solid = (color: Color, opacity?: Alias): Fill =>
  opacity === undefined ? { kind: "solid", color } : { kind: "solid", color, opacity }
const toneLine: Readonly<Record<Tone, Fill>> = {
  base: solid({ var: "text2" }, "{opacity.650}"),
  structure: solid({ var: "text" }, "{opacity.650}"),
  subject: solid({ var: "text" }, "{opacity.900}"),
  lit: solid({ var: "accent1" }),
  ghost: solid({ var: "text2" }, "{opacity.650}"),
}
const highlight = solid({ var: "background", tint: 1 }, "{opacity.650}")
const quietLine = solid({ var: "text2" }, "{opacity.400}")
const filled = (fill: Fill): Look => ({ fills: [fill], strokes: [], weight: hairline })
const lined = (stroke: Fill, weight: Alias = hairline): Look => ({ fills: [], strokes: [stroke], weight })

type Seen = { readonly tone: Tone; readonly quiet: boolean }

export function seenAs(scene: Scene): (part: Part | Arrow) => Seen {
  const { highlight } = scene
  if (highlight === undefined) return (part) => ({ tone: part.tone, quiet: false })
  return (part) => {
    if (part.name === highlight || part.group === highlight || ("on" in part && part.on === highlight))
      return { tone: "lit", quiet: false }
    return { tone: part.tone === "lit" ? "subject" : part.tone, quiet: true }
  }
}

const lineOf = ({ tone, quiet }: Seen) => (quiet ? quietLine : toneLine[tone])

function solidPieces(
  prism: { readonly name: string; readonly part: { readonly name: string } },
  faces: Faces,
  room: FigureRoom,
  seen: Seen,
  shadows: readonly Stroke[] = [],
): readonly Drawn[] {
  const lit = seen.tone === "lit"
  if (seen.tone === "ghost")
    return [
      {
        name: `${prism.name} edge`,
        look: lined(lineOf(seen), hairline),
        rings: faces.outline,
        hull: prism.part.name,
        shape: faces.hull.points,
        clear: true,
      },
    ]
  const { lift } = room
  const reflectance = lit || seen.quiet ? 1 : Math.max(lift?.top ?? 0, Math.min(1, room.finish[seen.tone]))
  const ground = (tint: number) => solid({ var: "background", tint: tint / (reflectance || 1) })
  const body = lit
    ? solid({ var: "accent1", tint: room.litBody })
    : lift !== undefined
      ? ground(lift.top)
      : reflectance === 1
        ? solid({ var: "background" })
        : solid({ var: "text", tint: reflectance })
  const pieces: Drawn[] = [{ name: prism.name, look: filled(body), rings: [faces.hull], hull: prism.part.name }]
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
  if (faces.bevel !== undefined)
    pieces.push({ name: `${prism.name} bevel`, look: filled(highlight), rings: faces.bevel })
  if (shadows.length > 0)
    pieces.push({
      name: `${prism.name} shadow`,
      look: filled(solid({ var: lift === undefined ? "text" : "background" }, "{opacity.200}")),
      rings: shadows,
    })
  if (faces.creases.length > 0)
    pieces.push({ name: `${prism.name} crease`, look: lined(highlight), rings: faces.creases })
  pieces.push({
    name: `${prism.name} edge`,
    look: lined(lineOf(seen), lit ? "{stroke.thin}" : hairline),
    rings: faces.outline,
  })
  return pieces
}

function detailPieces(
  detail: Detail,
  host: Prism,
  hosts: readonly Prism[],
  by: readonly [number, number, number],
  view: ReturnType<typeof viewOf>,
  room: FigureRoom,
  seen: Seen,
) {
  const name = hosts.indexOf(host) === 0 ? detail.name : `${detail.name} on ${host.name}`
  const ink = room.lift !== undefined && !seen.quiet && seen.tone !== "lit" ? toneLine.subject : lineOf(seen)
  const stroke = lined(ink, detail.kind === "needle" ? "{stroke.thin}" : hairline)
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
    { name, look: filled(ink), rings: flat(spots) },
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

export type FigureSketch = {
  readonly w: number
  readonly h: number
  readonly pieces: readonly FigurePiece[]
  readonly callouts: readonly Callout[]
  readonly cycles: number
  readonly solids: readonly {
    readonly name: string
    readonly part: string
    readonly planes: ReturnType<typeof planesOf>
    readonly points: ReturnType<typeof pointsOf>
    readonly footprint?: Prism["footprint"]
    readonly z0?: number
    readonly z1?: number
  }[]
}

export function sketchFigure(
  scene: Scene,
  room: FigureRoom,
  tally: Tally = { work: 0, limit: figureCaps.steps },
  { checked = true, rough = false }: { readonly checked?: boolean; readonly rough?: boolean } = {},
): FigureSketch {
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
  const crossing = checked ? interlocked(prisms, tally) : undefined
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
  const shared = checked ? sharedVolume([...prisms, ...rounds], tally) : undefined
  if (shared === "slow") throw slow()
  if (shared !== undefined) {
    throw new BlockPropertyError(
      "parts",
      `figure: ${shared[0] === shared[1] ? `${quote(shared[0])} passes through itself` : `${quoted(shared)} pass through each other`}. Parts meet flush, tangent or rim on surface: move one so they only touch, and write a shaft through a housing as the pieces that show, each ending on the housing's face`,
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
  if (tangled !== undefined && checked)
    throw new BlockPropertyError(
      "parts",
      `figure: at this camera ${quoted(tangled)} each cover the next in a ring, so no order draws them right: split one of them into two parts where it crosses another, or move them apart`,
    )
  const offset = offsetsOf(scene)
  const seenOf = seenAs(scene)
  const casters = [...prisms, ...rounds].filter(({ part }) => seenOf(part).tone !== "ghost")
  const details = scene.parts.filter((part): part is Detail => "on" in part)
  const ordered = order.map((at) => pieces[at]!)
  const pieceList: Drawn[] = runsOf(ordered, view).flatMap((run): readonly Drawn[] => {
    const prism = run[0]!
    if (tally.work > tally.limit) throw slow()
    const seen = seenOf(prism.part)
    const shadows = seen.tone === "ghost" ? [] : contactShadows(prism, casters, view, tally, room.shadowReach)
    if (isRound(prism))
      return solidPieces(
        prism,
        roundFaces(prism.pipe ? loftOf(run as Round[]) : prism, view, tally),
        room,
        seen,
        shadows,
      ).filter(({ rings }) => rings.length > 0)
    const hosts = pieces.filter((each) => each.part === prism.part).filter((each): each is Prism => !isRound(each))
    const on = details.filter((detail) => detail.on === prism.part.name)
    return [
      ...solidPieces(prism, facesOf(prism, view), room, seen, shadows),
      ...on.flatMap((detail) => detailPieces(detail, prism, hosts, offset(detail.group), view, room, seenOf(detail))),
    ].filter(({ rings }) => rings.length > 0)
  })
  const allBounds = [...prisms, ...rounds].map(({ bounds }) => bounds)
  const span = Math.max(
    ...[0, 1, 2].map(
      (axis) => Math.max(...allBounds.map((b) => b[axis]![1])) - Math.min(...allBounds.map((b) => b[axis]![0])),
    ),
  )
  const arrowList = scene.arrows.flatMap((arrow): readonly Drawn[] => {
    tally.work += f.arcSamples * f.pointWork
    const part = scene.parts.find(({ name }) => name === arrow.on)!
    const own = [...prisms, ...rounds].filter((piece) => piece.part.name === arrow.on).map(({ bounds }) => bounds)
    if (own.length === 0) return []
    const host = hostOf(own, part.kind === "pipe" ? part.points : undefined, offset(part.group))
    const { outline, middle } = arrowShape(arrow, host, span, view)
    const seen = seenOf(arrow)
    const color = seen.quiet ? quietLine : seen.tone === "lit" ? toneLine.lit : solid({ var: "text2" })
    return [
      {
        name: arrow.name,
        look: filled(color),
        rings: [{ points: outline, closed: true }],
        hull: arrow.name,
        anchor: middle,
      },
    ]
  })
  pieceList.push(...arrowList)
  const hulls = pieceList.flatMap(({ hull, rings, shape, clear, anchor }) =>
    hull === undefined
      ? []
      : [{ part: hull, points: shape ?? rings[0]!.points, ...(clear ? { clear } : {}), ...(anchor ? { anchor } : {}) }],
  )
  const drawn = pieceList.flatMap(({ rings }) => rings.flatMap(({ points }) => points))
  const spans = [0, 1].map(
    (axis) => Math.max(...drawn.map((point) => point[axis]!)) - Math.min(...drawn.map((point) => point[axis]!)),
  )
  const least = f.leastShown * Math.max(...spans)
  const shown = scene.pins.flatMap(({ on }, at) => {
    const point = shownPoint(hulls, on, least, tally)
    return point === undefined ? [] : [{ on, point, at }]
  })
  const anchors = shown.map(({ point }) => point)
  const { place, callouts } = arrange(
    drawn,
    anchors,
    shown.map(({ on }) => on),
    { w: room.w, h: room.h, pad },
    room.labels === undefined
      ? undefined
      : {
          ...room.labels,
          heights: shown.map(({ at }) => room.labels!.heights[at]!),
          ...(room.labels.steps ? { steps: shown.map(({ at }) => room.labels!.steps![at]) } : {}),
        },
  )
  const [w, h] = [room.w, room.h]
  const placed = pieceList.map((piece) => {
    if (tally.work > tally.limit) throw slow()
    return placedOf(piece, place, tally, rough)
  })
  if (tally.work > tally.limit) throw slow()
  const solids = ordered.map((piece) => ({
    name: piece.name,
    part: piece.part.name,
    planes: planesOf(piece),
    points: pointsOf(piece),
    ...(isRound(piece) ? {} : { footprint: piece.footprint, z0: piece.z0, z1: piece.z1 }),
  }))
  return { w, h, pieces: placed, callouts, cycles, solids }
}

export function paintFigure(scene: Scene, room: FigureRoom, tally: Tally = { work: 0, limit: figureCaps.steps }) {
  const sketch = sketchFigure(scene, room, tally)
  const { w, h, cycles, solids, callouts } = sketch
  const layers = sketch.pieces.flatMap((piece) => layersOf(piece, h))
  const seen = new Map<string, number>()
  const named = layers.map((layer) => {
    const count = (seen.get(layer.name) ?? 0) + 1
    seen.set(layer.name, count)
    return count === 1 ? layer : { ...layer, name: `${layer.name} (${String(count)})` }
  })
  return {
    w,
    h,
    layers: named,
    cycles,
    solids,
    callouts,
    work: tally.work,
    count: layers.length + callouts.length * f.calloutLayers,
    fits: layers.length + callouts.length * f.calloutLayers <= figureCaps.layers,
  }
}

type Paint = { readonly color: string; readonly opacity?: number; readonly weight: number }

export function liveFigure(
  scene: Scene,
  room: FigureRoom,
  number: (alias: Alias) => number,
  color: (value: Color) => string,
  rough = false,
) {
  const sketch = sketchFigure(scene, room, { work: 0, limit: Infinity }, { checked: false, rough })
  const paint = (fill: Fill | undefined, weight: number): Paint | undefined =>
    fill === undefined || !("color" in fill)
      ? undefined
      : {
          color: color(fill.color as Color),
          ...(fill.opacity === undefined
            ? {}
            : { opacity: typeof fill.opacity === "string" ? number(fill.opacity as Alias) : fill.opacity }),
          weight,
        }
  const pieces = sketch.pieces.map(({ look, paths }) => {
    const fill = paint(look.fills[0], 0)
    const stroke = paint(look.strokes[0], number(look.weight))
    return { ...(fill === undefined ? {} : { fill }), ...(stroke === undefined ? {} : { stroke }), paths }
  })
  return { pieces, camera: scene.camera, apart: scene.pose.apart }
}
