import {
  applyMatrix,
  identityMatrix,
  invertMatrix,
  multiplyMatrix,
  type Resolved,
  type ResolvedPaint,
} from "@airdesign/doom"
import { type Matrix, sightMatrix, zoomOf } from "./geometry.js"
import { type Mover, moverOf, resting, sightAt } from "./motion.js"
import { type Posed, posed } from "./posed.js"
import type { Carry, FlatShot, Key, Track } from "./shot.js"

type Stand = {
  readonly node: Resolved
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly zoom: number
  readonly rotate: number
}

const leaves = 0.4
const comes = 0.35
const settles = 0.8
const kept = "before:"

const whole = { w: 0.5, h: 0.5 }

function standOf({ node, matrix }: Pick<Posed, "node" | "matrix">, view: Matrix): Stand {
  const seen = multiplyMatrix(view, matrix)
  const zoom = zoomOf(seen)
  const { w, h } = node.box
  const { x, y } = applyMatrix(seen, { x: w * whole.w, y: h * whole.h })
  return { node, x, y, w: w * zoom, h: h * zoom, zoom, rotate: (Math.atan2(seen[1], seen[0]) * 180) / Math.PI }
}

function found(
  nodes: readonly Resolved[],
  id: string,
  poses: Mover | null,
  beat: number,
  parent: Matrix,
): Posed | null {
  for (const node of nodes) {
    const one = posed(node, poses === null ? resting : poses.now(node.id, beat), parent)
    if (node.id === id) return one
    const inner = found(node.children, id, poses, beat, one.inside)
    if (inner !== null) return inner
  }
  return null
}

const parentOf = (nodes: readonly Resolved[], id: string, parent: Matrix): Matrix | null => {
  for (const node of nodes) {
    if (node.id === id) return parent
    const inner = parentOf(node.children, id, posed(node, resting, parent).inside)
    if (inner !== null) return inner
  }
  return null
}

const renamed = (node: Resolved): Resolved => ({
  ...node,
  id: `${kept}${node.id}`,
  children: node.children.map(renamed),
})

const without = (nodes: readonly Resolved[], ids: ReadonlySet<string>): Resolved[] =>
  nodes.flatMap((node) => (ids.has(node.id) ? [] : [{ ...node, children: without(node.children, ids) }]))

const eachIn = (nodes: readonly Resolved[]): Resolved[] => nodes.flatMap((node) => [node, ...eachIn(node.children)])

const earlier = (tracks: readonly Track[], beats: number): Track[] =>
  tracks.map((track) => ({ ...track, keys: track.keys.map((key) => ({ ...key, at: key.at - beats })) }))

const only = (paints: readonly ResolvedPaint[]) => {
  const [first] = paints
  return paints.length === 1 && first?.kind === "solid" ? first.color : undefined
}

const fading = (from: number, to: number, opacity: readonly [number, number]): Track => ({
  keys: [
    { at: from, opacity: opacity[0] },
    { at: to, opacity: opacity[1], ease: "even" },
  ],
})

const saysOf = ({ text }: Resolved) =>
  text?.lines.map(({ runs }) => runs.map((run) => run.text).join("")).join("\n") ?? null

export function carriedOver(before: FlatShot, after: FlatShot, { pairs, beats, ease }: Carry): FlatShot {
  const [leaving, arriving] = [moverOf(before), moverOf(after)]
  const { w, h } = after.size
  const seenBefore = sightMatrix(sightAt(before.camera, before.size, before.beats), w, h)
  const seenAfter = sightMatrix(sightAt(after.camera, after.size, 0), w, h)
  const view = multiplyMatrix(invertMatrix(seenAfter), seenBefore)
  const motion: Record<string, readonly Track[]> = { ...after.motion }
  const add = (id: string, ...tracks: readonly Track[]) => (motion[id] = [...(motion[id] ?? []), ...tracks])
  const inside = new Map<string, Resolved>()
  const above: Resolved[] = []
  const gone = new Set<string>()

  for (const node of eachIn(before.layers)) {
    const own = before.motion[node.id]
    if (own !== undefined) add(`${kept}${node.id}`, ...earlier(own, before.beats))
  }

  for (const [from, to] of pairs) {
    const [old, next] = [
      found(before.layers, from, leaving, before.beats, identityMatrix),
      found(after.layers, to, arriving, Infinity, identityMatrix),
    ]
    if (old === null || next === null) continue
    gone.add(from)
    const holder = parentOf(after.layers, to, identityMatrix) ?? identityMatrix
    const back = invertMatrix(holder)
    const start = standOf(old, multiplyMatrix(back, view))
    const end = standOf(next, back)
    const place = { x: start.x - end.x, y: start.y - end.y, rotate: start.rotate - end.rotate }
    const home = { x: 0, y: 0, rotate: 0 }
    const move = (first: Partial<Key>, last: Partial<Key>): Track => ({
      keys: [
        { at: 0, ...place, ...first },
        { at: beats, ...home, ...last, ease },
      ],
    })
    const copy: Resolved = renamed(old.node)
    if (next.node.text !== null && old.node.text !== null) {
      const sizes = [old.node, next.node].map(({ text }) => text?.lines[0]?.runs[0]?.size ?? 1)
      const scale = (sizes[0]! * start.zoom) / (sizes[1]! * end.zoom)
      const ink = [old.node, next.node].map(({ text }) => text?.lines[0]?.runs[0]?.color)
      const colours = ink[0] === undefined || ink[1] === undefined ? [{}, {}] : [{ ink: ink[0] }, { ink: ink[1] }]
      add(to, move({ scale, ...colours[0] }, { scale: 1, ...colours[1] }))
      if (saysOf(old.node) === saysOf(next.node)) continue
      add(to, fading(0, beats * comes, [0, 1]))
      const { box } = copy
      above.push({ ...copy, box: { ...box, x: end.x - box.w / 2, y: end.y - box.h / 2, rotation: 0 } })
      motion[copy.id] = [
        { keys: move({ scale: start.zoom, ...colours[0] }, { scale: start.zoom / scale, ...colours[1] }).keys },
        fading(0, beats * comes, [1, 0]),
      ]
      continue
    }
    const [fill, own] = [only(old.node.fills), only(next.node.fills)]
    const corner = old.node.radius[0] * start.zoom
    add(
      to,
      move(
        { w: start.w, h: start.h, radius: corner, ...(fill === undefined || own === undefined ? {} : { fill }) },
        {
          w: next.node.box.w,
          h: next.node.box.h,
          radius: next.node.radius[0],
          ...(fill === undefined || own === undefined ? {} : { fill: own }),
        },
      ),
    )
    for (const child of next.node.children) add(child.id, fading(beats * comes, beats * settles, [0, 1]))
    const { box } = copy
    const shell = fill !== undefined && own !== undefined ? { fills: [], strokes: [], effects: [] } : { effects: [] }
    inside.set(to, {
      ...copy,
      ...shell,
      box: {
        ...box,
        x: (next.node.box.w - box.w) / 2,
        y: (next.node.box.h - box.h) / 2,
        rotation: 0,
      },
    })
    motion[copy.id] = [{ keys: [{ at: 0, scale: start.zoom }] }, fading(0, beats * leaves, [1, 0])]
  }

  const filled = (node: Resolved): Resolved => {
    const children = node.children.map(filled)
    const old = inside.get(node.id)
    return { ...node, children: old === undefined ? children : [old, ...children] }
  }
  const zoom = zoomOf(view)
  const middle = applyMatrix(view, { x: before.size.w / 2, y: before.size.h / 2 })
  const rest: Resolved = {
    id: `${kept}rest`,
    type: "frame",
    box: { x: 0, y: 0, ...before.size, rotation: 0, flipH: false, flipV: false },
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
    children: without(before.layers, gone).map(renamed),
  }
  motion[rest.id] = [
    { keys: [{ at: 0, x: middle.x - before.size.w / 2, y: middle.y - before.size.h / 2, scale: zoom }] },
    fading(0, beats * leaves, [1, 0]),
  ]
  return {
    ...after,
    leaving: { ground: before.ground, beats: beats * leaves },
    layers: [rest, ...after.layers.map(filled), ...above],
    motion,
  }
}
