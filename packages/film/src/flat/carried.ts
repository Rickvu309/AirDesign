import { applyMatrix, invertMatrix, multiplyMatrix, type Resolved, type ResolvedPaint } from "@airdesign/doom"
import { hasBody } from "./effects.js"
import { zoomOf } from "./geometry.js"
import { leftId, moverOf, sightInto } from "./motion.js"
import { across, found, type Found, type Spot, type Stand, standOf, turnBetween } from "./stood.js"
import type { Carry, FlatShot, Key, Pose, Track } from "./shot.js"
import { anchorIn, inkOf, sameLook, sizeOf } from "./worded.js"

const covers = 0.2
const leaves = 0.4
const comes = 0.35
const settles = 0.8
const said = { leaves: 0.2, comes: 0.15 }
const placing = ["x", "y", "rotate", "scale", "scaleX", "scaleY", "opacity"] as const
const shaping = ["w", "h", "radius"] as const

const renamed = (node: Resolved): Resolved => ({ ...node, id: leftId(node.id), children: node.children.map(renamed) })

const without = (nodes: readonly Resolved[], ids: ReadonlySet<string>): Resolved[] =>
  nodes.flatMap((node) => (ids.has(node.id) ? [] : [{ ...node, children: without(node.children, ids) }]))

const eachIn = (nodes: readonly Resolved[]): Resolved[] => nodes.flatMap((node) => [node, ...eachIn(node.children)])

const lacking = (key: Key, names: readonly (keyof Pose)[]): Key =>
  Object.fromEntries(Object.entries(key).filter(([name]) => !(names as readonly string[]).includes(name))) as Key

const only = (paints: readonly ResolvedPaint[]) => {
  const [first] = paints
  return paints.length === 1 && first?.kind === "solid" ? first.color : undefined
}

const ramp = (name: "opacity" | "body", from: number, to: number, [start, end]: readonly [number, number]): Track => ({
  keys: [
    { at: from, [name]: start },
    { at: to, [name]: end, ease: "even" },
  ],
})

const spun = ({ x, y }: Spot, degrees: number, scale: number): Spot => {
  const angle = (degrees * Math.PI) / 180
  const [cos, sin] = [Math.cos(angle) * scale, Math.sin(angle) * scale]
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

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

export function carriedOver(before: FlatShot, after: FlatShot, { pairs, beats, ease }: Carry): FlatShot {
  const [leaving, arriving] = [moverOf(before), moverOf(after)]
  const motion: Record<string, readonly Track[]> = { ...after.motion }
  const add = (id: string, ...tracks: readonly Track[]) => (motion[id] = [...(motion[id] ?? []), ...tracks])
  const [below, above] = [new Map<string, Resolved>(), new Map<string, readonly Resolved[]>()]
  const places = new Map(eachIn(after.layers).map(({ id }, at) => [id, at]))
  const old = new Map<string, Found>()
  const joins = pairs
    .toSorted(([, one], [, other]) => (places.get(one) ?? 0) - (places.get(other) ?? 0))
    .filter(([from, to], at, all) => {
      const was = found(before.layers, from, leaving, before.beats)
      if (was === null || !places.has(to) || all.findIndex((each) => each[0] === from || each[1] === to) !== at)
        return false
      old.set(from, was)
      return true
    })
  const [gone, met] = [new Set(joins.map(([from]) => from)), new Set(joins.map(([, to]) => to))]

  const earlier = (id: string, dropped: readonly (keyof Pose)[] = []): Track[] =>
    (before.motion[id] ?? []).map((track) => {
      const names = track.by === undefined && track.part === undefined ? dropped : []
      return { ...track, keys: track.keys.map((key) => ({ ...lacking(key, names), at: key.at - before.beats })) }
    })
  for (const { id } of eachIn(before.layers)) motion[leftId(id)] = earlier(id)

  const during = (first: Partial<Pose>, last: Partial<Pose>): Track => ({
    pivot: [0.5, 0.5],
    until: beats,
    keys: [
      { at: 0, ...first },
      { at: beats, ...last, ease },
    ],
  })

  const copied = (
    { source, now }: Found,
    name: string,
    {
      more = {},
      dropped = [],
      from,
      to,
      scale,
    }: {
      readonly more?: Partial<Resolved>
      readonly dropped?: readonly (keyof Pose)[]
      readonly from: Partial<Pose> & Spot
      readonly to: Partial<Pose> & Spot
      readonly scale: readonly [number, number]
    },
    ...tracks: readonly Track[]
  ): Resolved => {
    const { w, h } = source.box
    const uneven = Math.sqrt(Math.abs(now.scaleX * now.scaleY)) || 1
    const id = `${leftId(source.id)}${name}`
    motion[id] = [
      ...earlier(source.id, [...placing, ...dropped]),
      {
        pivot: [0.5, 0.5],
        keys: [
          { at: 0, ...from, scale: scale[0], scaleX: now.scaleX / uneven, scaleY: now.scaleY / uneven },
          { at: beats, ...to, scale: scale[1], ease },
        ],
      },
      ...tracks,
    ]
    const box = { ...source.box, x: -w / 2, y: -h / 2, rotation: 0 }
    return { ...source, children: [], opacity: 1, ...more, id, box }
  }

  function carryWords(was: Found, next: Found, start: Stand, now: Stand, end: Stand, last: Found) {
    const [size, own] = [sizeOf(was.source), sizeOf(next.source)]
    const [one, other] = [anchorIn(was.source, next.source), anchorIn(next.source, next.source)]
    const scale = (size * start.zoom) / (own * now.zoom)
    const [ink, inkAfter] = [inkOf(was), inkOf(last)]
    const [painted, repainted] = ink === undefined || inkAfter === undefined ? [{}, {}] : [{ ink }, { ink: inkAfter }]
    const from = spun(one, start.turn, start.zoom)
    const back = spun(other, start.turn, scale * now.zoom)
    const { id } = next.source
    const turn = turnBetween(start.turn, now.turn)
    add(
      id,
      during(
        { x: start.x + from.x - back.x - now.x, y: start.y + from.y - back.y - now.y, rotate: turn, scale, ...painted },
        { x: 0, y: 0, rotate: 0, scale: 1, ...repainted },
      ),
    )
    if (sameLook(was, next)) return
    add(id, { ...ramp("opacity", beats * said.comes, beats * leaves, [0, 1]), until: beats })
    const zoom = (own * end.zoom) / size
    const [far, home] = [spun(other, end.turn, end.zoom), spun(one, end.turn, zoom)]
    const settled = { x: end.x + far.x - home.x, y: end.y + far.y - home.y, rotate: end.turn, ...repainted }
    const words = copied(
      was,
      "",
      {
        from: { x: start.x, y: start.y, rotate: end.turn + turnBetween(start.turn, end.turn), ...painted },
        to: settled,
        scale: [start.zoom, zoom],
      },
      ramp("opacity", 0, beats * said.leaves, [was.opacity, 0]),
    )
    above.set(id, [words])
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

  function carryShape(was: Found, next: Found, start: Stand, now: Stand, end: Stand, last: Found) {
    const { id, text, radius, children } = next.source
    const even = radius.every((corner) => corner === radius[0]) || last.now.radius !== undefined
    const [fill, own] = [only(was.node.fills), only(last.node.fills)]
    const [painted, repainted] = fill === undefined || own === undefined ? [{}, {}] : [{ fill }, { fill: own }]
    const cornered = (corner: number) => (even ? { radius: corner } : {})
    add(
      id,
      during(
        {
          x: start.x - now.x,
          y: start.y - now.y,
          rotate: turnBetween(start.turn, now.turn),
          w: start.wide / now.zoom,
          h: start.tall / now.zoom,
          ...cornered(start.radius / now.zoom),
          ...painted,
        },
        {
          x: 0,
          y: 0,
          rotate: 0,
          w: last.node.box.w,
          h: last.node.box.h,
          ...cornered(last.node.radius[0]),
          ...repainted,
        },
      ),
      { ...ramp("body", 0, beats * covers, [0, 1]), until: beats },
    )
    if (text !== null) add(id, { ...ramp("opacity", beats * comes, beats * settles, [0, 1]), by: "line" })
    children.forEach(show)

    const { zoom } = start
    const spot = { x: start.x, y: start.y, rotate: end.turn + turnBetween(start.turn, end.turn) }
    const home = { x: end.x, y: end.y, rotate: end.turn }
    const shape = { w: start.wide / zoom, h: start.tall / zoom, radius: start.radius / zoom }
    const reshaped = { w: end.wide / zoom, h: end.tall / zoom, radius: end.radius / zoom }
    const scale = [zoom, zoom] as const
    const seen = was.opacity
    const { source } = was
    const bodiless: Track = { keys: [{ at: 0, body: 0 }] }
    const goes = ramp("opacity", 0, beats * leaves, [seen, 0])
    const morph = { from: { ...spot, ...shape }, to: { ...home, ...reshaped }, scale, dropped: shaping }
    const body = copied(
      was,
      ":body",
      {
        ...morph,
        dropped: [...shaping, "fill"],
        from: { ...morph.from, ...(fill === undefined ? {} : { fill }) },
        to: { ...morph.to, ...(own === undefined || fill === undefined ? {} : { fill: own }) },
        more: { text: null },
      },
      ramp("opacity", beats * covers, beats * leaves, [seen, 0]),
    )
    below.set(id, body)
    const inner = without(source.children, gone).map(renamed)
    const inside = copied(was, "", { ...morph, more: { text: null, children: inner } }, bodiless, goes)
    const words = copied(was, ":words", { from: spot, to: home, scale }, bodiless, goes)
    above.set(id, source.text === null ? [inside] : [inside, words])
  }

  for (const [from, to] of joins) {
    const was = old.get(from)!
    const next = found(after.layers, to, moverOf({ layers: after.layers, motion }), 0)!
    const last = found(after.layers, to, arriving, beats)!
    const back = invertMatrix(next.parent)
    const start = standOf(was, multiplyMatrix(back, across(before, was.top, after, next.top)))
    const [now, end] = [standOf(next, back), standOf(last, invertMatrix(last.parent))]
    const plain = [was.source, next.source].every(
      (node) => node.text !== null && !hasBody(node) && node.strokes.length === 0,
    )
    if (plain) carryWords(was, next, start, now, end, last)
    else carryShape(was, next, start, now, end, last)
    const seen = next.source.opacity
    if (was.opacity !== seen && seen > 0)
      add(to, { ...ramp("opacity", 0, beats * leaves, [was.opacity / seen, 1]), until: beats })
  }

  const filled = (nodes: readonly Resolved[]): Resolved[] =>
    nodes.flatMap((node) => {
      const under = below.get(node.id)
      return [
        ...(under === undefined ? [] : [under]),
        { ...node, children: filled(node.children) },
        ...(above.get(node.id) ?? []),
      ]
    })

  const rests: Resolved[] = []
  let depth: number | null = null
  let kept: Resolved[] = []
  const rest = () => {
    if (kept.length === 0) return
    const id = `${leftId("rest")}${rests.length === 0 ? "" : String(rests.length)}`
    const { w, h } = before.size
    const view = across(before, kept[0]!.id, after, null)
    const { x, y } = applyMatrix(view, { x: w / 2, y: h / 2 })
    const rotate = (Math.atan2(view[1], view[0]) * 180) / Math.PI
    rests.push(framed(id, before.size, without(kept, gone).map(renamed)))
    motion[id] = [
      { keys: [{ at: 0, x: x - w / 2, y: y - h / 2, rotate, scale: zoomOf(view) }] },
      ramp("opacity", 0, beats * leaves, [1, 0]),
    ]
    kept = []
  }
  for (const layer of before.layers) {
    const own = before.depth?.[layer.id] ?? 0
    if (own !== depth) rest()
    depth = own
    kept.push(layer)
  }
  rest()

  const depths = { ...after.depth }
  for (const { id } of after.layers)
    for (const copy of [below.get(id), ...(above.get(id) ?? [])])
      if (copy !== undefined && after.depth?.[id] !== undefined) depths[copy.id] = after.depth[id]
  return {
    ...after,
    leaving: { ground: before.ground, beats: beats * leaves, view: sightInto(before, null, before.beats) },
    layers: [...rests, ...filled(after.layers)],
    depth: depths,
    motion,
  }
}
