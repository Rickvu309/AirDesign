import { type TemplateNode, type TemplateProps, drawBlock } from "../../tree/index.js"
import { type Flat, project, viewOf } from "./camera.js"
import { paintOrder } from "./depth.js"
import { type Faces, type Mark, type Stroke, facesOf, knurlOf, marksOf } from "./faces.js"
import { type Prism, holds, offsetsOf, prismsOf } from "./prisms.js"
import { figureCaps, figureFacts as f } from "./facts.js"
import type { Detail, Scene, Tone } from "./scene.js"

type Fill = Exclude<NonNullable<TemplateProps["fills"]>[number], string>
type Color = { readonly var: "text" | "text2" | "accent1" | "background"; readonly tint?: number }
type Alias = `{${string}}`
type Look = { readonly fills: readonly Fill[]; readonly strokes: readonly Fill[]; readonly weight: Alias }
type Piece = { readonly name: string; readonly look: Look; readonly rings: readonly Stroke[] }
export type FigureRoom = {
  readonly w: number
  readonly h: number
  readonly pad: number
  readonly shade: readonly number[]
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

function solidPieces(prism: Prism, faces: Faces, room: FigureRoom): readonly Piece[] {
  const lit = prism.tone === "lit"
  const body = lit ? solid({ var: "accent1", tint: room.litBody }) : solid({ var: "background" })
  const pieces: Piece[] = [{ name: prism.name, look: filled(body), rings: [{ points: faces.hull, closed: true }] }]
  faces.shades.forEach((quads, shade) => {
    if (quads.length === 0) return
    const color: Color = lit
      ? { var: "accent1", tint: room.litShade[shade]! }
      : { var: "background", tint: room.shade[shade]! }
    pieces.push({
      name: `${prism.name} shade`,
      look: filled(solid(color)),
      rings: quads.map((points) => ({ points, closed: true })),
    })
  })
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

function layersOf(piece: Piece, place: (point: Flat) => Flat, height: number): readonly TemplateNode[] {
  const rings = piece.rings.map(({ points, closed }) => ({ points: points.map(place), closed }))
  const groups: (typeof rings)[] = [[]]
  let length = 0
  for (const ring of rings) {
    const cost = ring.points.length * f.pointChars + 2
    if (length + cost > f.pathLimit - f.pathMargin && groups.at(-1)!.length > 0) {
      groups.push([])
      length = 0
    }
    groups.at(-1)!.push(ring)
    length += cost
  }
  return groups.map((group, at) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const { points } of group)
      for (const [x, y] of points)
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
    ;[x0, y0] = [x0 - edge, y0 - edge]
    const [w, h] = [x1 + edge - x0, y1 + edge - y0]
    const d = group
      .map(
        ({ points, closed }) =>
          points
            .map(
              ([x, y], index) =>
                `${index === 0 ? "M" : index === 1 ? "L" : " "}${figure((x - x0) / w)} ${figure((y - y0) / h)}`,
            )
            .join("") + (closed ? "Z" : ""),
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
      .map(({ points, closed }) => ({ points: points.map((point) => project(point, view)), closed }))
  const { lines, spots } = marksOf(detail, by, room.marks)
  return [
    { name, look: stroke, rings: flat(lines) },
    { name, look: filled(toneLine[detail.tone]), rings: flat(spots) },
  ]
}

export function paintFigure(scene: Scene, room: FigureRoom) {
  const { pad } = room
  const view = viewOf(scene.camera)
  const { pieces, order, cycles } = paintOrder(prismsOf(scene), view)
  const offset = offsetsOf(scene)
  const details = scene.parts.filter((part): part is Detail => "on" in part)
  const pieceList = order.flatMap((at) => {
    const prism = pieces[at]!
    const hosts = pieces.filter((each) => each.part === prism.part)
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
  const w = (maxX - minX) * scale + 2 * pad
  const h = (maxY - minY) * scale + 2 * pad
  const place = ([x, y]: Flat): Flat => [(x - minX) * scale + pad, (y - minY) * scale + pad]
  const layers = pieceList.flatMap((piece) => layersOf(piece, place, h))
  const seen = new Map<string, number>()
  const named = layers.map((layer) => {
    const count = (seen.get(layer.name) ?? 0) + 1
    seen.set(layer.name, count)
    return count === 1 ? layer : { ...layer, name: `${layer.name} (${String(count)})` }
  })
  const solids = order.map((at) => pieces[at]!).map(({ name, footprint, z0, z1 }) => ({ name, footprint, z0, z1 }))
  return { w, h, layers: named, cycles, solids, fits: layers.length <= figureCaps.layers }
}
