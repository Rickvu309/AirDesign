import type { Resolved, Timing } from "@airdesign/doom"
import { type Directed, type Plan, planOf, textOf } from "../plan/plan.js"
import { pathsIn } from "../plan/stand.js"
import { spreadOf } from "../plan/tracks.js"
import { type Moves, type Span, spansOf } from "../plan/when.js"
import { touchedBy } from "../see/brief.js"
import { type Places, placesIn } from "../see/places.js"
import { type Staged, tellsMore } from "../see/staged.js"
import { reading, wordsSaid } from "../see/words.js"
import { followedIn } from "./pace.js"
import { readingsIn } from "./readings.js"
import { lineOf, type Pull, shiftedBy, slowing, wantedBy } from "./shift.js"
import { answers, keyOf, nodesIn, type Node, type Part, touch, waitsFor } from "./waits.js"

type Stop = "start" | "end" | "first" | "next" | "read" | "follow"
export type Room = { readonly least: number; readonly most: number; readonly stops: readonly [Stop, Stop] }
type Edge = readonly [first: string, edge: "start" | "end", then: string, until: "start" | "end"]
type Kind = "by" | "longer"
type Held = { readonly parts: readonly Part[]; readonly inside?: readonly Part[] }
type Shifted = ReturnType<typeof shiftedBy>
type Film = { readonly bpm: number; readonly closing: boolean }

const seconds = { stays: 0.4, ending: 1.5 } as const
const step = 0.25
const closely = 0.01
const exact = 0.002
const longest = 64
const least = 1
const sliver = 0.02

const has = (path: readonly Resolved[] | undefined, id: string) => path?.some((node) => node.id === id) === true
const pullBy = (kind: Kind, value: number): Pull => (kind === "by" ? { by: value } : { longer: value })

function edgesOf(staged: Staged, nodes: ReadonlyMap<string, Node>) {
  const paths = pathsIn(staged.directed.layers)
  const all = [...nodes.values()].filter(({ fixed }) => !fixed)
  const edges: Edge[] = []
  for (const { key, layer, start, refs, within } of all) {
    for (const other of all) {
      const isBefore = other.end <= start + touch
      if (other.comes && within.includes(other.layer) && other.start <= start)
        edges.push([other.key, isBefore ? "end" : "start", key, "start"])
      if (other.key === key) continue
      const isCause = refs.length === 0 && other.press && other.start <= start && start - other.end <= answers
      if (isBefore ? isCause || other.layer === layer : isCause)
        edges.push([other.key, isBefore ? "end" : "start", key, "start"])
    }
    for (const ref of refs) edges.push([ref, start >= nodes.get(ref)!.end - touch ? "end" : "start", key, "start"])
  }
  for (const press of staged.plan.presses) {
    const by = nodes.get(keyOf({ layer: press.by, move: press.move }))!
    const on = paths.get(touchedBy(staged, press) ?? "")
    for (const { key, layer, end } of all)
      if (layer !== by.layer && has(on, layer) && end <= by.end + touch) edges.push([key, "end", by.key, "end"])
  }
  for (const [at, { see, opens }] of staged.plan.looks.entries()) {
    const look = nodes.get(keyOf({ look: at }))!
    for (const node of all) {
      if (opens || see === undefined || !node.comes) continue
      if (has(paths.get(see), node.layer) && node.end <= look.end + touch)
        edges.push([node.key, "end", look.key, "end"])
    }
  }
  return edges
}

export function pullsOf(staged: Staged, places: Places, { bpm, closing }: Film, before: Directed | undefined) {
  const { directed } = staged
  const inBeats = (long: number) => (long * bpm) / 60
  const { beats } = directed.timing
  const sampled = (2 * reading.step * 60) / bpm
  const paths = pathsIn(directed.layers)
  const spread = spreadOf(paths)
  const all: Moves = { ...directed.unseen, ...directed.motion }
  const spansIn = (moves: Moves) => spansOf(moves, spread, [])
  const spans = spansIn(all)
  const nodes = nodesIn(directed, all, spans)
  const moves = new Map(
    Object.entries(all).flatMap(([layer, own]) =>
      own.moves.map((move) => [keyOf({ layer, move: move.id }), move] as const),
    ),
  )
  const edges = edgesOf(staged, nodes)
  const follows = followedIn(staged, places, (long) => (long * 60) / bpm)
  const faultsOf = ({ faults }: Plan) => new Set(faults.map((fault) => JSON.stringify(fault)))
  let asItIs: { readonly faults: ReadonlySet<string>; readonly read: ReturnType<typeof readingsIn> } | undefined
  const asIs = () => (asItIs ??= { faults: faultsOf(staged.plan), read: readingsIn(staged, places, bpm) })

  function restOf({ key, layer }: Node): number {
    const move = moves.get(key)
    const node = paths.get(layer)?.at(-1)
    const words =
      move === undefined || node === undefined || !tellsMore(move) ? 0 : wordsSaid(move.to?.text ?? textOf(node))
    const read = words === 0 ? 0 : reading.start + words * reading.each
    return inBeats(Math.max(closing ? seconds.ending : seconds.stays, read))
  }

  function madeBy({ motion, timing }: Shifted): Directed {
    const unseen = directed.unseen && { unseen: motion(directed.unseen) }
    return { ...directed, ...unseen, motion: motion(directed.motion), timing: timing(directed.timing) }
  }

  function pullOf({ parts, inside }: Held) {
    const waits = waitsFor(nodes, parts, inside)
    const { held, own: mine, led } = waits
    const slows = slowing(waits)
    const slowed = slowing({ nodes, held: mine })
    const long = slowed.length === 0 ? 0 : lineOf(slowed).end - lineOf(slowed).start
    const isMoved = (key: string) => held.has(key) || led.has(key)
    const own = edges.filter(
      ([first, , then]) => (isMoved(first) || isMoved(then)) && !(held.has(first) && held.has(then)),
    )
    const rests = new Map([...held, ...led.keys()].map((key) => [key, restOf(nodes.get(key)!)]))
    const quick = slows.map((node) => {
      const move = moves.get(node.key)
      const long = node.end - node.start
      return {
        key: node.key,
        least: Math.min(long, inBeats(move === undefined ? 0.7 : follows(node.layer, move, node))),
      }
    })
    const shot = { directed, all, spansIn }

    function stopOf(pull: Pull): Stop | undefined {
      const wanted = wantedBy(waits, pull)
      const now = (key: string) => wanted.get(key) ?? nodes.get(key)!
      for (const [key, { start, end }] of wanted) {
        const { layer, mark, end: ended } = nodes.get(key)!
        if (start < (layer === "" && mark === undefined ? sliver : -closely)) return "start"
        if (end > Math.max(ended, beats - rests.get(key)!) + closely) return "end"
      }
      if ("longer" in pull && quick.some(({ key, least }) => now(key).end - now(key).start < least - closely))
        return "follow"
      for (const [key, { start, end }] of wanted)
        if (nodes.get(key)!.drifts && led.has(key) && end - start < least) return "next"
      for (const [first, edge, then, until] of own) {
        const gap = now(then)[until] - now(first)[edge]
        const was = nodes.get(then)![until] - nodes.get(first)![edge]
        if (gap < Math.min(0, was) - closely) return isMoved(then) ? "first" : "next"
      }
      return undefined
    }

    function lateStopOf(pull: Pull): Stop | undefined {
      const shifted = shiftedBy(shot, waits, pull)
      for (const [key, { start }] of shifted.wanted) {
        const { layer } = nodes.get(key)!
        const move = moves.get(key)
        if (move !== undefined && Math.abs(shifted.spans.get(layer)!.get(move.id)!.start - start) > closely)
          return "next"
      }
      const made = madeBy(shifted)
      const plan = planOf(made, before, closing)
      const { faults, read } = asIs()
      if ([...faultsOf(plan)].some((fault) => !faults.has(fault))) return "next"
      const reads = readingsIn({ ...staged, directed: made, plan }, placesIn({ shot: plan.shot, kept: {} }), bpm)
      const lasting = (each: typeof read, id: string) =>
        each.reduce((long, { layer, stands }) => long + (layer === id ? stands : 0), 0)
      const lacks = read.some(({ layer, least }) => {
        const was = lasting(read, layer)
        return lasting(reads, layer) < (was >= least ? least : was - sampled)
      })
      return lacks ? "read" : undefined
    }

    function edgeOf(kind: Kind, way: 1 | -1): readonly [number, Stop] {
      const search = (test: (pull: Pull) => Stop | undefined, from: number, to: number) => {
        let [good, bad, why] = [from, to, test(pullBy(kind, to * way))]
        if (why === undefined) return undefined
        while (bad - good > exact) {
          const half = (good + bad) / 2
          const stop = test(pullBy(kind, half * way))
          if (stop === undefined) good = half
          else [bad, why] = [half, stop]
        }
        return [good, why] as const
      }
      const far = kind === "longer" && way < 0 ? long : longest
      let found: readonly [number, Stop] = [far, way < 0 ? "start" : "end"]
      for (let at = 0; at < far; at += step) {
        const next = search(stopOf, at, Math.min(far, at + step))
        if (next === undefined) continue
        found = next
        break
      }
      const [reach, why] = found[0] <= closely ? found : (search(lateStopOf, 0, found[0]) ?? found)
      return [Math.max(0, Math.round((reach - closely) * 100) / 100), why]
    }

    const rooms = new Map<Kind, Room>()
    function roomOf(kind: Kind): Room {
      const found = rooms.get(kind)
      if (found !== undefined) return found
      const [[less, before], [more, after]] = [edgeOf(kind, -1), edgeOf(kind, 1)]
      const room: Room = { least: less === 0 ? 0 : -less, most: more, stops: [before, after] }
      rooms.set(kind, room)
      return room
    }

    function shift(kind: Kind, value: number, lines: readonly Held[]) {
      const shifted = shiftedBy(shot, waits, pullBy(kind, value))
      const { wanted, motion, timing } = shifted
      const made = madeBy(shifted)
      return {
        motion,
        timing: (stored: Timing) => timing(stored),
        directed: made,
        shot: (after: Directed | undefined) => planOf(made, after, closing).shot,
        lines: lines.map(({ parts: each }) => {
          const keys = [...waitsFor(nodes, each).held]
          return { ...lineOf(keys.map((key) => wanted.get(key) ?? nodes.get(key)!)), comes: keys.some(isMoved) }
        }),
      }
    }
    return { slows: long > 0, roomOf, shift }
  }

  const known = new WeakMap<Held, ReturnType<typeof pullOf>>()
  const pulled = (moment: Held) => {
    const pull = known.get(moment) ?? pullOf(moment)
    known.set(moment, pull)
    return pull
  }

  const lineFor = (parts: readonly Part[]): Span =>
    lineOf([...waitsFor(nodes, parts).held].map((key) => nodes.get(key)!))
  return { pulled, lineFor }
}
