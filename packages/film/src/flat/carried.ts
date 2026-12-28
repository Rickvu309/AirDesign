import { applyMatrix, identityMatrix, invertMatrix, multiplyMatrix, type Resolved, sameValue } from "@airdesign/doom"
import { wholeArea } from "./band.js"
import type { Region } from "./brush.js"
import { hasBody } from "./effects.js"
import { feelAt } from "./feel.js"
import { coversAll, seenArea } from "./covers.js"
import { framed } from "./framed.js"
import { grown, type Matrix, shared, sightMatrix, zoomOf } from "./geometry.js"
import { freeId, leftId, mixed, moverOf, type Mover, type Now, overName } from "./motion.js"
import { startsShown } from "./starts-shown.js"
import { sighterOf } from "./sight.js"
import { repointed } from "./repointed.js"
import { loosened } from "./riding.js"
import { between, foundAt, type Found, nearTurn, ownStand, pathTo, spun, type Stand, standOf } from "./stood.js"
import type { Carry, FlatShot, Opening, Track } from "./shot.js"
import { anchorIn, inkOf, onlyColor, sameLook, sizeOf } from "./worded.js"

export type Carried = {
  readonly shot: FlatShot
  readonly steered: ReadonlyMap<string, (beat: number) => Now>
  readonly bodies: ReadonlyMap<string, Resolved>
  readonly lands: ReadonlyMap<string, number>
}

const leaves = 0.4
const comes = 0.35
const settles = 0.8
const said = { leaves: 0.2, comes: 0.15 }
const least = 1e-4
const near = 24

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

type Span = { readonly at: number; readonly end: number; readonly share: (part: number) => number }

const spanOf = (at: number, beats: number): Span => ({ at, end: at + beats, share: (part) => at + beats * part })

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
  const lands = new Map<string, number>()
  const moving: Mover = { ...arriving, now: (id, beat) => steered.get(id)?.(beat) ?? arriving.now(id, beat) }
  const bands: Record<string, Opening> = {}
  const opensFrom = before.band ?? wholeArea
  const beside = new Map<string, readonly Resolved[]>()
  const freed = new Set<string>()
  const wasOut = new Set(loosened(before)(before.beats - 1e-6))

  const places = new Map(eachIn(after.layers).map(({ id }, at) => [id, at]))
  const joins = pairs
    .filter(({ from, to }, at) => pairs.findIndex((each) => each.from === from || each.to === to) === at)
    .toSorted((one, other) => (places.get(one.to) ?? 0) - (places.get(other.to) ?? 0))
    .flatMap(({ from, to, ...own }) => {
      const span = spanOf(own.at ?? 0, own.beats ?? beats)
      const [old, next] = [pathTo(before.layers, from), pathTo(after.layers, to)]
      if (old === null || next === null || old.at(-1)!.mask || next.at(-1)!.mask) return []
      return [{ was: foundAt(old, leaving, before.beats), old, path: next, span, ease: own.ease ?? ease }]
    })
  const covers = joins.find(({ path, span }) => coversAll(after, arriving, looks, path, span.end))?.span
  const showing = (span: Span): readonly [number, number] =>
    span === covers ? [span.share(0.6), span.end] : [span.share(comes), span.share(settles)]
  const gone = new Set(joins.map(({ was }) => was.source.id))
  const met = new Map(joins.map(({ was, path }) => [path.at(-1)!.id, was.source.id]))

  for (const { id } of eachIn(before.layers))
    motion[leftId(id)] = (before.motion[id] ?? []).map((track) => ({
      ...track,
      keys: track.keys.map(({ on, ...key }) => ({
        ...key,
        at: key.at - before.beats,
        ...(on === undefined ? {} : { on: { ...on, layer: leftId(on.layer) } }),
      })),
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

  function held(path: readonly Resolved[], old: readonly Resolved[], { at: from, end }: Span): boolean {
    const nearest = path.slice(0, -1).findLastIndex(({ id }) => met.has(id))
    const outer = met.get(path[nearest]?.id ?? "")
    if (path.length > 1 && nearest < 0 && !sameValue(before.band, after.band)) return true
    if (from > 0 && path.slice(0, -1).some(({ id }) => met.has(id) || arriving.moves(id))) return true
    if (outer !== undefined && !old.some(({ id }) => id === outer)) return true
    const seen = (id: string) => Math.min(moving.now(id, from).opacity, moving.now(id, end).opacity)
    return path.slice(nearest + 1).some((node, at, chain) => {
      const siblings = at === 0 ? (path[nearest]?.children ?? after.layers) : chain[at - 1]!.children
      const masked = siblings.slice(0, siblings.indexOf(node) + 1).some(({ mask }) => mask)
      return masked || (at < chain.length - 1 && (node.clip || node.opacity * seen(node.id) < 1))
    })
  }

  function show(node: Resolved, from: number, to: number) {
    if (met.has(node.id)) return
    if (!eachIn(node.children).some(({ id }) => met.has(id))) {
      add(node.id, ramp("opacity", from, to, [0, 1]))
      return
    }
    add(node.id, ramp("body", from, to, [0, 1]))
    if (node.text !== null) add(node.id, { ...ramp("opacity", from, to, [0, 1]), by: "line" })
    for (const child of node.children) show(child, from, to)
  }

  type Way = {
    readonly was: Found
    readonly source: Resolved
    readonly start: Stand
    readonly span: Span
    readonly eased: (beat: number) => number
    readonly own: (beat: number) => { readonly now: Now; readonly stand: Stand }
  }
  type Steering = { readonly to: (beat: number) => Now; readonly copies: readonly Resolved[] }
  const opacityAt = ({ was, source }: Way, now: Now, share: number) =>
    now.opacity * share + ((1 - share) * was.opacity) / Math.max(least, source.opacity)

  function words(way: Way): Steering {
    const { was, source, start, span, eased, own } = way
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
    const same = sameLook(was, { source, now: own(span.at).now }) && arriving.type(source.id).length === 0
    const to = (beat: number): Now => {
      const { now } = own(beat)
      const share = along(beat, span.at, span.share(leaves))
      const opacity = same
        ? opacityAt(way, now, share)
        : now.opacity * along(beat, span.share(said.comes), span.share(leaves))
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
      const opacity = was.opacity * (1 - along(beat, span.at, span.share(said.leaves)))
      return { ...standing(was.source, was.now, placed, false), ...inkAt(beat), opacity }
    })
    return { to, copies: [copy] }
  }

  function shape(way: Way): Steering {
    const { was, source, start, span, eased, own } = way
    const usual = own(span.end).stand.zoom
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
      const share = along(beat, span.at, span.share(leaves))
      return {
        ...standing(source, now, stand, true),
        ...(uniform || now.radius !== undefined ? { radius: stand.radius / Math.max(least, stand.zoom) } : {}),
        ...fillAt(beat),
        opacity: opacityAt(way, now, share),
        blur: was.now.blur * (1 - share) + now.blur * share,
        body: now.body * share,
      }
    }
    const [shows, shown] = showing(span)
    for (const child of source.children) show(child, shows, shown)
    if (source.text !== null) add(source.id, { ...ramp("opacity", shows, shown, [0, 1]), by: "line" })

    const oldAt = (beat: number, reshapes: boolean): Now => {
      const stand = { ...standAt(beat), zoom: start.zoom, uneven: start.uneven }
      return {
        ...standing(was.source, was.now, stand, reshapes),
        ...(reshapes ? { radius: stand.radius / start.zoom } : {}),
        opacity: was.opacity * (1 - along(beat, span.at, span.share(leaves))),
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
  for (const { was, old, path, span, ease: feel } of joins) {
    const source = path.at(-1)!
    const { id } = source
    const top = path[0]!.id
    const free = held(path, old, span) || old.some((each) => wasOut.has(each.id))
    const around = (beat: number) => (free ? holderAt(path, beat) : identityMatrix)
    const sight = across(was.top, top)
    const own = (beat: number) => {
      const now = arriving.now(id, beat)
      return { now, stand: ownStand(source, now, around(beat)) }
    }
    const stood = standOf(was, free ? sight : multiplyMatrix(invertMatrix(holderAt(path, span.at)), sight))
    const start = { ...stood, turn: nearTurn(stood.turn, own(span.at).stand.turn) }
    const plain = [was.source, source].every(
      (node) => node.text !== null && !hasBody(node) && node.strokes.length === 0,
    )
    const { to, copies } = (plain ? words : shape)({
      was,
      source,
      start,
      span,
      own,
      eased: (beat) => feelAt(feel, Math.max(0, beat - span.at) / (span.end - span.at)),
    })
    const kept = (beat: number) => arriving.now(id, beat)
    for (const each of [id, freeId(id), ...copies.map((copy) => copy.id)]) lands.set(each, span.end)
    const opening = { from: opensFrom, at: span.at, beats: span.end - span.at, ease: feel }
    const crosses = [freeId(id), ...(free || path.length > 1 ? [] : [id]), ...copies.map((copy) => copy.id)]
    for (const each of crosses)
      if (span.end >= (bands[each] ? bands[each].at + bands[each].beats : 0)) bands[each] = opening
    if (free) {
      freed.add(id)
      const landed = (beat: number) => along(beat, span.share(settles), span.end)
      const landing = (beat: number) => {
        const now = to(beat)
        const holder = holderAt(path, beat)
        if (zoomOf(holder) < least) return { ...now, opacity: 0 }
        return standing(source, now, ownStand(source, now, invertMatrix(holder)), now.w !== undefined)
      }
      steered.set(freeId(id), (beat) => {
        const now = beat < span.end ? to(beat) : kept(beat)
        return { ...now, opacity: now.opacity * Math.min(1, 2 - 2 * landed(beat)) }
      })
      steered.set(id, (beat) => {
        if (beat >= span.end) return kept(beat)
        const now = landed(beat) > 0 ? landing(beat) : kept(beat)
        return { ...now, opacity: now.opacity * Math.min(1, 2 * landed(beat)) }
      })
      loose.push({ id, top, copies })
    } else {
      steered.set(id, (beat) => (beat < span.end ? to(beat) : kept(beat)))
      beside.set(id, copies)
    }
  }
  for (const layer of after.layers)
    if (startsShown(after.motion[layer.id])) show(layer, ...showing(covers ?? spanOf(0, beats)))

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
  const lifted = (frame: string): Resolved[] =>
    loose
      .filter(({ top }) => top === frame)
      .flatMap(({ id, copies }) => {
        const root = { ...freedFrom(pathTo(layers, id)!.at(-1)!), mask: false }
        return [root, ...copies].map((copy) => asDeepAs(frame, copy))
      })

  function rests(nodes: readonly Resolved[], name: string, goes: Track): Resolved[] {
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
      bands[id] = { from: opensFrom, at: Infinity, beats: 0, ease: "cut" }
      motion[id] = [{ keys: [{ at: 0, x: x - w / 2, y: y - h / 2, rotate, scale: zoomOf(view) }] }, goes]
      return framed(id, before.size, without(run.layers, gone).map(renamed))
    })
  }
  const tops = new Set(joins.map(({ was }) => was.top))
  const over = before.layers.findLastIndex(({ id }) => tops.has(id)) + 1

  const fades = ramp("opacity", 0, beats * leaves, [1, 0])
  const stays: Track =
    covers === undefined
      ? fades
      : {
          keys: [
            { at: 0, opacity: 1 },
            { at: covers.end, opacity: 0, ease: "cut" },
          ],
        }
  const areasOf = (path: readonly Resolved[]): Region[] => [
    seenArea(before, leaving, looked, path, before.beats),
    ...path.at(-1)!.children.flatMap((child) => areasOf([...path, child])),
  ]
  const [under, upon] = [before.layers.slice(0, over), before.layers.slice(over)]
  const taken = joins.flatMap(({ old }) => areasOf(old).map((area) => grown(area, near)))
  const above = new Set<Resolved>()
  for (const layer of upon) {
    const areas = areasOf([layer])
    if (covers !== undefined && !areas.some((area) => taken.some((each) => shared(each, area).w > 0))) continue
    above.add(layer)
    taken.push(...areas)
  }

  const partsOf = (id: string) => [
    freeId(id),
    ...[...(beside.get(id) ?? []), ...loose.flatMap((each) => (each.id === id ? each.copies : []))].map(
      (copy) => copy.id,
    ),
  ]

  const shot = {
    ...after,
    ...(sameValue(before.band, after.band) ? {} : { bands }),
    leaving: {
      ground: before.ground,
      left: before.beats,
      ...(covers === undefined ? { from: 0, to: beats * leaves } : { from: covers.end, to: covers.end }),
      view: looked(null, before.beats),
    },
    layers: [
      ...rests([...under, ...upon.filter((layer) => !above.has(layer))], "rest", stays),
      ...layers.flatMap((layer) => [layer, ...lifted(layer.id)]),
      ...rests(above.size === 0 ? [] : [...under.filter(({ mask }) => mask).slice(-1), ...above], overName, fades),
    ],
    depth,
    motion,
    out: [
      ...(after.out ?? []).flatMap((each) => [each.layer, ...partsOf(each.layer)].map((layer) => ({ ...each, layer }))),
      ...[...wasOut].flatMap((id) => {
        const join = joins.find(({ was }) => was.source.id === id)
        if (join === undefined) return [{ layer: leftId(id), from: 0 }]
        return partsOf(join.path.at(-1)!.id).map((layer) => ({ layer, from: 0, to: join.span.end }))
      }),
    ],
  }
  const landed = joins.map(({ was, path }) => {
    const { id } = path.at(-1)!
    return { was, layer: freed.has(id) ? freeId(id) : id, view: across(was.top, path[0]!.id) }
  })
  return { shot: { ...shot, motion: repointed(shot, steered, landed) }, steered, bodies, lands }
}
