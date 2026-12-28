import { applyMatrix, identityMatrix, invertMatrix, multiplyMatrix, type Resolved } from "@airdesign/doom"
import { by, type Matrix, sightMatrix, zoomOf } from "./geometry.js"
import { between } from "./line.js"
import type { Mover, Now } from "./motion.js"
import { posed } from "./posed.js"
import type { FlatShot, Key, On, Track } from "./shot.js"
import { nearer, sighterOf } from "./sight.js"
import { foundAt, pathTo, type Spot } from "./stood.js"

export type Scene = Pick<FlatShot, "layers"> & Partial<FlatShot>

export const rides = ({ keys }: Track) => keys.some(({ on }) => on !== undefined)

type Place = { readonly at: number; readonly on: On } | { readonly at: number; readonly x: number; readonly y: number }

function placesOf(keys: readonly Key[]) {
  let [x, y] = [0, 0]
  return keys.flatMap((key) => {
    const { at, on, ease: feel = "soft" } = key
    if (on === undefined && key.x === undefined && key.y === undefined) return []
    ;[x, y] = on === undefined ? [key.x ?? x, key.y ?? y] : [0, 0]
    const value: Place = on === undefined ? { at, x, y } : { at, on }
    return [{ at, value, feel }]
  })
}

export type Across = (from: string, to: string, beat: number) => Matrix

const middleOf = ({ size = { w: 0, h: 0 } }: Scene) => by(size.w / 2, size.h / 2)

export function evenly(scene: Scene): Across {
  const middle = middleOf(scene)
  const near = (id: string) => nearer(scene.depth?.[id])
  return (from, to) => {
    const larger = near(to) / near(from)
    return multiplyMatrix(multiplyMatrix(middle, [larger, 0, 0, larger, 0, 0]), invertMatrix(middle))
  }
}

export function asSeen(
  { id = "", layers, camera, size, beats, depth = {}, ground = null, band }: Scene,
  mover: Mover,
): Across {
  if (camera === undefined || size === undefined || beats === undefined) return () => identityMatrix
  const sightOf = sighterOf(
    { id, layers, camera, size, beats, depth, ground, ...(band === undefined ? {} : { band }) },
    mover,
  )
  return (from, to, beat) => {
    if ((depth[from] ?? 0) === (depth[to] ?? 0)) return identityMatrix
    const [seen, sees] = [from, to].map((each) => sightMatrix(sightOf(each, beat), size.w, size.h))
    return multiplyMatrix(invertMatrix(sees!), seen!)
  }
}

export function rider(scene: Scene, mover: Mover, across: Across) {
  const paths = new Map<string, readonly Resolved[] | null>()
  const pathOf = (id: string) => {
    const path = paths.get(id) ?? pathTo(scene.layers, id)
    paths.set(id, path)
    return path
  }
  const lines = new Map<Track, ReturnType<typeof placesOf>>()
  const lineOf = (track: Track) => {
    const line = lines.get(track) ?? placesOf(track.keys)
    lines.set(track, line)
    return line
  }
  const asked = new Set<string>()
  const pointOf = ({ node, matrix }: ReturnType<typeof posed>, x: number, y: number) =>
    applyMatrix(matrix, { x: node.box.w * x, y: node.box.h * y })

  function toward({ layer, x, y, own: [ownX, ownY] = [0.5, 0.5] }: On, id: string, now: Now, beat: number): Spot {
    const [path, target] = [pathOf(id), pathOf(layer)]
    if (path === null || target === null || target.some((each) => each.id === id)) return { x: 0, y: 0 }
    const parent = path.length === 1 ? identityMatrix : foundAt(path.slice(0, -1), mover, beat).inside
    if (zoomOf(parent) < 1e-6) return { x: 0, y: 0 }
    const seen = applyMatrix(across(target[0]!.id, path[0]!.id, beat), pointOf(foundAt(target, mover, beat), x, y))
    const wanted = applyMatrix(invertMatrix(parent), seen)
    const held = pointOf(posed(path.at(-1)!, { ...now, x: 0, y: 0 }, identityMatrix), ownX, ownY)
    return { x: wanted.x - held.x, y: wanted.y - held.y }
  }

  return function ridden(id: string, tracks: readonly { track: Track; delay: number }[], now: Now, beat: number): Now {
    if (asked.has(id)) return now
    asked.add(id)
    let { x, y } = now
    const spotOf = (place: Place): Spot => ("on" in place ? toward(place.on, id, now, beat) : place)
    for (const { track, delay } of tracks) {
      const { from, to, time } = between(lineOf(track), beat - delay)!
      const [start, end] = [spotOf(from), spotOf(to)]
      x += start.x + (end.x - start.x) * time
      y += start.y + (end.y - start.y) * time
    }
    asked.delete(id)
    return { ...now, x, y }
  }
}

export const ridesAt = (tracks: readonly Track[] = [], beat: number): boolean =>
  tracks.some(({ by, part, keys }) => {
    if (by !== undefined || part !== undefined) return false
    const places = placesOf(keys)
    const next = places.findIndex(({ at }) => at > beat)
    const [from, to] = [places.at(next < 0 ? -1 : Math.max(0, next - 1)), places[next]]
    return (from !== undefined && "on" in from.value) || (to !== undefined && "on" in to.value && to.feel !== "cut")
  })

type Span = { readonly from: number; readonly to: number }

const meeting = (one: Span, other: Span): Span => ({
  from: Math.max(one.from, other.from),
  to: Math.min(one.to, other.to),
})

function ridesOn(tracks: readonly Track[], carries: (layer: string) => boolean): Span[] {
  return tracks.flatMap(({ keys }) => {
    const places = placesOf(keys)
    return places.flatMap(({ value }, at) =>
      "on" in value && carries(value.on.layer)
        ? [{ from: places[at - 1]?.at ?? -Infinity, to: places[at + 1]?.at ?? Infinity }]
        : [],
    )
  })
}

export function loosened({ layers, motion, beats, out = [] }: FlatShot): (beat: number) => readonly string[] {
  if (out.length === 0) return () => []
  const order: Resolved[] = []
  const visit = (node: Resolved) => {
    order.push(node)
    node.children.forEach(visit)
  }
  layers.forEach(visit)
  const holds = (node: Resolved, id: string) => pathTo([node], id) !== null

  function ridersOf(root: Resolved, whole: Span) {
    const above = order.slice(order.indexOf(root) + 1).filter(({ id }) => !holds(root, id))
    const spans = new Map<Resolved, Span[]>()
    const add = (carrier: Resolved, during: Span) => {
      for (const node of above) {
        if (spans.has(node) || holds(node, carrier.id)) continue
        const met = ridesOn(motion[node.id] ?? [], (id) => holds(carrier, id))
          .map((span) => meeting(span, during))
          .filter(({ from, to }) => to > from)
        if (met.length === 0) continue
        spans.set(node, met)
        for (const span of met) add(node, span)
      }
    }
    add(root, whole)
    return above.flatMap((node) => (spans.get(node) ?? []).map((span) => ({ ...span, id: node.id })))
  }

  const taken = out.flatMap(({ layer, ...span }) => {
    const from = span.from <= 0 ? -Infinity : span.from
    const to = span.to === undefined || span.to >= beats ? Infinity : span.to
    const root = order.find(({ id }) => id === layer)
    return root === undefined ? [] : [{ root, from, to, riders: ridersOf(root, { from, to }) }]
  })
  const during = (beat: number) => (span: Span) => beat >= span.from && beat < span.to
  return (beat) => {
    const now = taken.filter(during(beat))
    const listed = now
      .toSorted((one, other) => Number(holds(other.root, one.root.id)) - Number(holds(one.root, other.root.id)))
      .flatMap(({ root, riders }) => [root.id, ...riders.filter(during(beat)).map(({ id }) => id)])
    return listed.filter((id, at) => listed.lastIndexOf(id) === at)
  }
}
