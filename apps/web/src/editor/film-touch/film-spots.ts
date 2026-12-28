import * as doom from "@airdesign/doom"
import type { OpenFilm } from "@airdesign/film"
import type { Preview } from "../canvas-gestures/index"
import {
  ancestorsOf,
  apply,
  invert,
  linear,
  type Matrix,
  type Placed,
  type Point,
  type SlideGeometry,
} from "@/editing/slide-geometry"

export type PictureSpot = {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

type Size = { readonly w: number; readonly h: number }
type Standing = Awaited<ReturnType<OpenFilm["layers"]>>

export type Stood = Standing & { readonly rest: SlideGeometry; readonly frame: number }

export type Spot = {
  readonly picture: Matrix
  readonly moves: Matrix
  readonly travels: boolean
}

type Scene = {
  readonly stood: Stood | null
  readonly slide: doom.NodeId
  readonly size: Size
  readonly geometry: SlideGeometry
  readonly placed: ReadonlySet<string>
}

const unseen = 0.02
const times = doom.multiplyMatrix
const by = ({ x, y }: Point): Matrix => [1, 0, 0, 1, x, y]
const back = ({ x, y }: Point) => by({ x: -x, y: -y })
const turning = ([a, b, c, d]: Matrix): Matrix => [a, b, c, d, 0, 0]
const middleOf = ({ matrix, box }: Placed) => apply(matrix, { x: box.w / 2, y: box.h / 2 })
const share = (part: number, whole: number) => (whole === 0 ? 1 : part / whole)

export function spotOf({ stood, slide, size, geometry, placed }: Scene, id: doom.NodeId): Spot | null {
  const now = geometry.byId.get(id)
  const layer = stood?.layers.find((each) => each.shot === slide && each.id === id)
  if (stood === null || layer === undefined || now === undefined || layer.opacity <= unseen) return null
  const was = stood.rest.byId.get(id) ?? now
  const holder = was.parent === null ? undefined : stood.rest.byId.get(was.parent)
  const shares: Matrix = [size.w, 0, 0, size.h, 0, 0]
  const own: Matrix = [share(layer.w, was.box.w), 0, 0, share(layer.h, was.box.h), 0, 0]
  const posed = times(times(times(shares, layer.matrix), own), invert(was.matrix))
  const moves = times(turning(times(shares, layer.within)), invert(turning(holder?.matrix ?? doom.identityMatrix)))
  const [from, to] = [middleOf(was), middleOf(now)]
  const moved = { x: to.x - from.x, y: to.y - from.y }
  const picture = times(times(by(linear(moves, moved)), posed), back(moved))
  return {
    picture,
    moves: times(times(by(apply(picture, to)), moves), back(to)),
    travels: layer.travels || placed.has(id),
  }
}

export const leftFrom = (scene: Scene, id: doom.NodeId): boolean =>
  scene.stood === null || (scene.stood.rest.byId.has(id) && spotOf(scene, id) === null)

function posedAt(placed: Placed, picture: Matrix): Placed {
  const matrix = times(picture, placed.matrix)
  const [first, second, third, fourth] = placed.corners
  const corners = [
    apply(picture, first),
    apply(picture, second),
    apply(picture, third),
    apply(picture, fourth),
  ] as const
  const xs = corners.map(({ x }) => x)
  const ys = corners.map(({ y }) => y)
  return {
    ...placed,
    matrix,
    content: times(picture, placed.content),
    corners,
    bounds: { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) },
    rotation: (Math.atan2(matrix[1], matrix[0]) * 180) / Math.PI,
  }
}

export function standingNow(scene: Scene, ids: readonly doom.NodeId[]): SlideGeometry {
  const byId = new Map(
    ids.flatMap((id) => {
      const placed = scene.geometry.byId.get(id)
      const spot = spotOf(scene, id)
      return placed === undefined || spot === null ? [] : [[id, posedAt(placed, spot.picture)] as const]
    }),
  )
  return { roots: [], byId }
}

const paints = ({ node: { fills, strokes, text, geometry } }: Placed) =>
  fills.length > 0 || strokes.length > 0 || text !== null || geometry?.kind === "icon"

export function besides(scene: Scene, ids: readonly doom.NodeId[]): readonly Placed["bounds"][] {
  const inside = (id: doom.NodeId) => ancestorsOf(scene.geometry, id).some((each) => ids.includes(each.id))
  const drawn = [...scene.geometry.byId.values()].flatMap((placed) =>
    paints(placed) && !inside(placed.id) ? [placed.id] : [],
  )
  return [...standingNow(scene, drawn).byId.values()].map(({ bounds }) => bounds)
}

export function chainsUnder(
  scene: Scene,
  at: Point,
  locked: (id: doom.NodeId) => boolean,
  beside: (placed: Placed) => boolean,
): readonly (readonly Placed[])[] {
  const { stood, slide, size, geometry } = scene
  if (at.x < 0 || at.y < 0 || at.x > size.w || at.y > size.h) return []
  return (stood?.under(at.x / size.w, at.y / size.h) ?? []).flatMap(({ shot, id }) => {
    const chain = shot === slide ? ancestorsOf(geometry, id as doom.NodeId) : []
    const last = chain.at(-1)
    if (last === undefined || !paints(last) || locked(last.id)) return []
    const now = standingNow(scene, [last.id]).byId.get(last.id)
    return now !== undefined && beside(now) ? [] : [chain]
  })
}

const without = (layers: readonly doom.Resolved[], id: string): readonly doom.Resolved[] =>
  layers.flatMap((layer) => (layer.id === id ? [] : [{ ...layer, children: without(layer.children, id) }]))

export const lessLayer = <Shot extends { readonly layers: readonly doom.Resolved[] }>(
  shot: Shot,
  id: string,
): Shot => ({
  ...shot,
  layers: without(shot.layers, id),
})

export function onlyLayer(nodes: readonly doom.Resolved[], id: string): readonly doom.Resolved[] {
  return nodes.flatMap((node) => {
    if (node.id === id) return [{ ...node, opacity: 1 }]
    const children = onlyLayer(node.children, id)
    return children.length === 0
      ? []
      : [{ ...node, opacity: 1, fills: [], strokes: [], effects: [], text: null, mask: false, clip: false, children }]
  })
}

type Guide = Preview["guides"][number]

export function placedGuide(guide: Guide, where: Matrix): Guide {
  const upright = (guide.kind === "snap") === (guide.axis === "x")
  const side = guide.kind === "snap" ? guide.at : guide.across
  const along = (place: number) => {
    const { x, y } = apply(where, upright ? { x: side, y: place } : { x: place, y: side })
    return upright ? { side: x, place: y } : { side: y, place: x }
  }
  const [from, to] = [along(guide.from), along(guide.to)]
  const span = { from: from.place, to: to.place }
  return guide.kind === "snap"
    ? { ...guide, ...span, at: from.side, marks: guide.marks.map((mark) => along(mark).place) }
    : { ...guide, ...span, across: from.side }
}
