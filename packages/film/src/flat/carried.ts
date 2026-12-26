import { applyMatrix, identityMatrix, invertMatrix, multiplyMatrix, type Resolved } from "@airdesign/doom"
import { hasBody } from "./effects.js"
import { feelAt } from "./feel.js"
import { type Matrix, sightMatrix, zoomOf } from "./geometry.js"
import { leftId, mixed, moverOf, type Mover, type Now } from "./motion.js"
import { sighterOf } from "./sight.js"
import { between, foundAt, type Found, nearTurn, ownStand, pathTo, spun, type Stand, standOf } from "./stood.js"
import type { Carry, FlatShot, Track } from "./shot.js"
import { anchorIn, inkOf, onlyColor, sameLook, sizeOf } from "./worded.js"

export type Carried = {
  readonly shot: FlatShot
  readonly steered: ReadonlyMap<string, (beat: number) => Now>
  readonly bodies: ReadonlyMap<string, Resolved>
}

const leaves = 0.4
const comes = 0.35
const settles = 0.8
const said = { leaves: 0.2, comes: 0.15 }
const least = 1e-4

const renamed = (node: Resolved): Resolved => ({ ...node, id: leftId(node.id), children: node.children.map(renamed) })

const without = (nodes: readonly Resolved[], ids: ReadonlySet<string>): Resolved[] =>
  nodes.flatMap((node) => (ids.has(node.id) ? [] : [{ ...node, children: without(node.children, ids) }]))

const eachIn = (nodes: readonly Resolved[]): Resolved[] => nodes.flatMap((node) => [node, ...eachIn(node.children)])

const ramp = (name: "opacity" | "body", from: number, to: number, [start, end]: readonly [number, number]): Track => ({
  keys: [
    { at: from, [name]: start },
    { at: to, [name]: end, ease: "even" },
  ],
})

const along = (beat: number, from: number, to: number) => Math.min(1, Math.max(0, (beat - from) / (to - from)))

const framed = (id: string, size: FlatShot["size"], children: readonly Resolved[]): Resolved => ({
  id,
  type: "frame",
  box: { x: 0, y: 0, ...size, rotation: 0, flipH: false, flipV: false },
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
  children,
})

function standing({ box }: Resolved, now: Now, stand: Stand, reshapes: boolean): Now {
  const scale = Math.max(least, stand.zoom)
  const { uneven } = stand
  return {
    ...now,
    x: stand.x - box.x - box.w / 2,
    y: stand.y - box.y - box.h / 2,
    rotate: stand.turn - box.rotation,
    scale,
    scaleX: uneven,
    scaleY: 1 / uneven,
    pivot: [0.5, 0.5],
    ...(reshapes ? { w: stand.wide / scale / uneven, h: (stand.tall / scale) * uneven } : {}),
  }
}

export function carriedOver(before: FlatShot, after: FlatShot, { pairs, beats, ease }: Carry): Carried {
  const [leaving, arriving] = [moverOf(before), moverOf(after)]
  const [looked, looks] = [sighterOf(before, leaving), sighterOf(after, arriving)]
  const across = (from: string | null, to: string | null): Matrix => {
    const { w, h } = after.size
    const last = sightMatrix(looked(from, before.beats), w, h)
    return multiplyMatrix(invertMatrix(sightMatrix(looks(to, 0), w, h)), last)
  }
  const motion: Record<string, readonly Track[]> = { ...after.motion }
  const add = (id: string, track: Track) => (motion[id] = [...(motion[id] ?? []), track])
  const steered = new Map<string, (beat: number) => Now>()
  const bodies = new Map<string, Resolved>()
  const moving: Mover = { ...arriving, now: (id, beat) => steered.get(id)?.(beat) ?? arriving.now(id, beat) }
  const beside = new Map<string, readonly Resolved[]>()
  const freed = new Set<string>()
  const freeId = (id: string) => `free:${id}`

  const places = new Map(eachIn(after.layers).map(({ id }, at) => [id, at]))
  const joins = pairs
    .filter(([from, to], at) => pairs.findIndex((each) => each[0] === from || each[1] === to) === at)
    .toSorted(([, one], [, other]) => (places.get(one) ?? 0) - (places.get(other) ?? 0))
    .flatMap(([from, to]) => {
      const [old, next] = [pathTo(before.layers, from), pathTo(after.layers, to)]
      if (old === null || next === null || old.at(-1)!.mask || next.at(-1)!.mask) return []
      return [{ was: foundAt(old, leaving, before.beats), old, path: next }]
    })
  const gone = new Set(joins.map(({ was }) => was.source.id))
  const met = new Map(joins.map(({ was, path }) => [path.at(-1)!.id, was.source.id]))

  for (const { id } of eachIn(before.layers))
    motion[leftId(id)] = (before.motion[id] ?? []).map((track) => ({
      ...track,
      keys: track.keys.map((key) => ({ ...key, at: key.at - before.beats })),
    }))

  const copied = (was: Found, name: string, more: Partial<Resolved>, now: (beat: number) => Now): Resolved => {
    const { source } = was
    const id = `${leftId(source.id)}${name}`
    motion[id] = (motion[leftId(source.id)] ?? []).filter(({ by, part }) => by !== undefined || part !== undefined)
    steered.set(id, now)
    return { ...source, mask: false, children: [], opacity: 1, ...more, id }
  }

  function holderAt(path: readonly Resolved[], beat: number): Matrix {
    const last = path.slice(0, -1).findLastIndex(({ id }) => freed.has(id))
    const chain = path.slice(Math.max(0, last), -1)
    if (chain.length === 0) return identityMatrix
    const named: Mover = { ...moving, now: (id, at) => moving.now(freed.has(id) ? freeId(id) : id, at) }
    return foundAt(chain, named, beat).inside
  }

  function held(path: readonly Resolved[], old: readonly Resolved[]): boolean {
    const nearest = path.slice(0, -1).findLastIndex(({ id }) => met.has(id))
    const outer = met.get(path[nearest]?.id ?? "")
    if (outer !== undefined && !old.some(({ id }) => id === outer)) return true
    const seen = (id: string) => Math.min(moving.now(id, 0).opacity, moving.now(id, beats).opacity)
    return path.slice(nearest + 1).some((node, at, chain) => {
      const siblings = at === 0 ? (path[nearest]?.children ?? after.layers) : chain[at - 1]!.children
      const masked = siblings.slice(0, siblings.indexOf(node) + 1).some(({ mask }) => mask)
      return masked || (at < chain.length - 1 && (node.clip || node.opacity * seen(node.id) < 1))
    })
  }

  function show(node: Resolved) {
    if (met.has(node.id)) return
    const [from, to] = [beats * comes, beats * settles]
    if (!eachIn(node.children).some(({ id }) => met.has(id))) {
      add(node.id, ramp("opacity", from, to, [0, 1]))
      return
    }
    add(node.id, ramp("body", from, to, [0, 1]))
    if (node.text !== null) add(node.id, { ...ramp("opacity", from, to, [0, 1]), by: "line" })
    node.children.forEach(show)
  }

  type Way = {
    readonly was: Found
    readonly source: Resolved
    readonly start: Stand
    readonly own: (beat: number) => { readonly now: Now; readonly stand: Stand }
  }
  type Steering = { readonly to: (beat: number) => Now; readonly copies: readonly Resolved[] }
  const eased = (beat: number) => feelAt(ease, beat / beats)
  const opacityAt = ({ was, source }: Way, now: Now, share: number) =>
    now.opacity * share + (1 - share) * Math.min(1, was.opacity / Math.max(least, source.opacity))

  function words(way: Way): Steering {
    const { was, source, start, own } = way
    const [size, ownSize] = [sizeOf(was.source), sizeOf(source)]
    const [one, other] = [anchorIn(was.source, source), anchorIn(source, source)]
    const zoom = (size * start.zoom) / ownSize
    const [from, back] = [spun(one, start.turn, start.zoom), spun(other, start.turn, zoom)]
    const first = { ...start, zoom, uneven: 1, x: start.x + from.x - back.x, y: start.y + from.y - back.y }
    const standAt = (beat: number) => between(first, own(beat).stand, eased(beat))
    const ink = inkOf(was)
    const inkAt = (beat: number) => {
      const next = inkOf({ source, now: own(beat).now })
      return ink === undefined || next === undefined ? {} : { ink: mixed({ from: ink, to: next, time: eased(beat) }) }
    }
    const same = sameLook(was, { source, now: own(0).now }) && arriving.type(source.id).length === 0
    const to = (beat: number): Now => {
      const { now } = own(beat)
      const share = along(beat, 0, beats * leaves)
      const opacity = same ? opacityAt(way, now, share) : now.opacity * along(beat, beats * said.comes, beats * leaves)
      return {
        ...standing(source, now, standAt(beat), false),
        ...inkAt(beat),
        opacity,
        blur: now.blur * share + (same ? was.now.blur * (1 - share) : 0),
      }
    }
    if (same) return { to, copies: [] }
    const copy = copied(was, "", {}, (beat) => {
      const stand = standAt(beat)
      const near = (stand.zoom * ownSize) / size
      const [far, home] = [spun(other, stand.turn, stand.zoom), spun(one, stand.turn, near)]
      const placed = {
        ...stand,
        zoom: near,
        uneven: start.uneven,
        x: stand.x + far.x - home.x,
        y: stand.y + far.y - home.y,
      }
      const opacity = was.opacity * (1 - along(beat, 0, beats * said.leaves))
      return { ...standing(was.source, was.now, placed, false), ...inkAt(beat), opacity }
    })
    return { to, copies: [copy] }
  }

  function shape(way: Way): Steering {
    const { was, source, start, own } = way
    const usual = own(beats).stand.zoom
    const first = { ...start, zoom: usual > least ? usual : 1 }
    const standAt = (beat: number) => between(first, own(beat).stand, eased(beat))
    const fill = onlyColor(was.node.fills)
    const fillAt = (beat: number) => {
      const next = own(beat).now.fill ?? onlyColor(source.fills)
      return fill === undefined || next === undefined
        ? {}
        : { fill: mixed({ from: fill, to: next, time: eased(beat) }) }
    }
    const uniform = source.radius.every((corner) => corner === source.radius[0])
    const to = (beat: number): Now => {
      const { now } = own(beat)
      const stand = standAt(beat)
      const share = along(beat, 0, beats * leaves)
      return {
        ...standing(source, now, stand, true),
        ...(uniform || now.radius !== undefined ? { radius: stand.radius / Math.max(least, stand.zoom) } : {}),
        ...fillAt(beat),
        opacity: opacityAt(way, now, share),
        blur: was.now.blur * (1 - share) + now.blur * share,
        body: now.body * share,
      }
    }
    source.children.forEach(show)
    if (source.text !== null) add(source.id, { ...ramp("opacity", beats * comes, beats * settles, [0, 1]), by: "line" })

    const oldAt = (beat: number, reshapes: boolean): Now => {
      const stand = { ...standAt(beat), zoom: start.zoom, uneven: start.uneven }
      return {
        ...standing(was.source, was.now, stand, reshapes),
        ...(reshapes ? { radius: stand.radius / start.zoom } : {}),
        opacity: was.opacity * (1 - along(beat, 0, beats * leaves)),
        body: 0,
      }
    }
    const { text, children } = was.source
    const body = copied(was, ":body", { text: null }, (beat) => ({
      ...oldAt(beat, true),
      ...fillAt(beat),
      opacity: 1,
      body: 1,
    }))
    bodies.set(source.id, body)
    const inner = without(children, gone).map(renamed)
    const inside = copied(was, "", { text: null, children: inner }, (beat) => oldAt(beat, true))
    if (text === null) return { to, copies: [inside] }
    return { to, copies: [inside, copied(was, ":words", {}, (beat) => oldAt(beat, false))] }
  }

  const loose: { readonly id: string; readonly top: string; readonly copies: readonly Resolved[] }[] = []
  for (const { was, old, path } of joins) {
    const source = path.at(-1)!
    const { id } = source
    const top = path[0]!.id
    const free = held(path, old)
    const around = (beat: number) => (free ? holderAt(path, beat) : identityMatrix)
    const sight = across(was.top, top)
    const own = (beat: number) => {
      const now = arriving.now(id, beat)
      return { now, stand: ownStand(source, now, around(beat)) }
    }
    const stood = standOf(was, free ? sight : multiplyMatrix(invertMatrix(holderAt(path, 0)), sight))
    const start = { ...stood, turn: nearTurn(stood.turn, own(0).stand.turn) }
    const plain = [was.source, source].every(
      (node) => node.text !== null && !hasBody(node) && node.strokes.length === 0,
    )
    const { to, copies } = (plain ? words : shape)({ was, source, start, own })
    const kept = (beat: number) => arriving.now(id, beat)
    if (free) {
      freed.add(id)
      const lands = (beat: number) => along(beat, beats * settles, beats)
      const landing = (beat: number) => {
        const now = to(beat)
        const holder = holderAt(path, beat)
        if (zoomOf(holder) < least) return { ...now, opacity: 0 }
        return standing(source, now, ownStand(source, now, invertMatrix(holder)), now.w !== undefined)
      }
      steered.set(freeId(id), (beat) => {
        const now = beat < beats ? to(beat) : kept(beat)
        return { ...now, opacity: now.opacity * (1 - lands(beat)) }
      })
      steered.set(id, (beat) => {
        if (beat >= beats) return kept(beat)
        return lands(beat) > 0 ? landing(beat) : { ...kept(beat), opacity: 0 }
      })
      loose.push({ id, top, copies })
    } else {
      steered.set(id, (beat) => (beat < beats ? to(beat) : kept(beat)))
      beside.set(id, copies)
    }
  }
  for (const layer of after.layers) if (after.motion[layer.id] === undefined) show(layer)

  const depth: Record<string, number> = { ...after.depth }
  const asDeepAs = (id: string, copy: Resolved) => {
    if (depth[id] !== undefined) depth[copy.id] = depth[id]
    return copy
  }
  const filled = (nodes: readonly Resolved[]): Resolved[] =>
    nodes.flatMap((node) => {
      const copies = (beside.get(node.id) ?? []).map((copy) => asDeepAs(node.id, copy))
      return [{ ...node, children: filled(node.children) }, ...copies]
    })
  const layers = filled(after.layers)

  const freedFrom = (node: Resolved): Resolved => {
    const id = freeId(node.id)
    const [tracks, now, body] = [motion[node.id], steered.get(node.id), bodies.get(node.id)]
    if (tracks !== undefined) motion[id] = tracks
    if (now !== undefined && !steered.has(id)) steered.set(id, now)
    if (body !== undefined) bodies.set(id, body)
    return { ...node, id, children: node.children.map(freedFrom) }
  }
  const above = loose.flatMap(({ id, top, copies }) => {
    const root = { ...freedFrom(pathTo(layers, id)!.at(-1)!), mask: false }
    return [root, ...copies].map((copy) => asDeepAs(top, copy))
  })

  function rests(nodes: readonly Resolved[], name: string): Resolved[] {
    const runs: { deep: number; layers: Resolved[] }[] = []
    for (const layer of nodes) {
      const deep = before.depth?.[layer.id] ?? 0
      if (runs.at(-1)?.deep === deep) runs.at(-1)!.layers.push(layer)
      else runs.push({ deep, layers: [layer] })
    }
    return runs.map((run, at) => {
      const id = `${leftId(name)}${at === 0 ? "" : String(at)}`
      const { w, h } = before.size
      const view = across(run.layers[0]!.id, null)
      const { x, y } = applyMatrix(view, { x: w / 2, y: h / 2 })
      const rotate = (Math.atan2(view[1], view[0]) * 180) / Math.PI
      motion[id] = [
        { keys: [{ at: 0, x: x - w / 2, y: y - h / 2, rotate, scale: zoomOf(view) }] },
        ramp("opacity", 0, beats * leaves, [1, 0]),
      ]
      return framed(id, before.size, without(run.layers, gone).map(renamed))
    })
  }
  const tops = new Set(joins.map(({ was }) => was.top))
  const over = before.layers.findLastIndex(({ id }) => tops.has(id)) + 1

  const shot = {
    ...after,
    leaving: { ground: before.ground, beats: beats * leaves, view: looked(null, before.beats) },
    layers: [
      ...rests(before.layers.slice(0, over), "rest"),
      ...layers,
      ...above,
      ...rests(before.layers.slice(over), "over"),
    ],
    depth,
    motion,
  }
  return { shot, steered, bodies }
}
