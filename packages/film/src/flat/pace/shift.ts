import { type Move, sameValue, type Timing } from "@airdesign/doom"
import { looksOf } from "../plan/camera.js"
import type { Directed } from "../plan/plan.js"
import type { Moves, Span, Spans } from "../plan/when.js"
import { keyOf, markOf, type Node, touch, type Waits } from "./waits.js"

export type Pull = { readonly by: number } | { readonly longer: number }
type Timed = Pick<Move, "with" | "after" | "before" | "plus" | "at">
type Shot = {
  readonly directed: Directed
  readonly all: Moves
  readonly spansIn: (moves: Moves) => Spans
}

const nearly = 2e-3
const passes = 24
const dip = 0.5
const kept = (value: number) => Number(value.toFixed(3))

const dips = ({ press, start, end }: Node) => press && end - start < dip
export const slowing = ({ nodes, held }: Pick<Waits, "nodes" | "held">) =>
  [...held].map((key) => nodes.get(key)!).filter((node) => !dips(node) && node.end - node.start > nearly)
export const lineOf = (all: readonly Span[]): Span => ({
  start: Math.min(...all.map(({ start }) => start)),
  end: Math.max(...all.map(({ end }) => end)),
})
function rateOf(waits: Waits, pull: Pull) {
  if ("by" in pull) return 1
  const { start, end } = lineOf(slowing({ ...waits, held: waits.own }))
  return Math.max(0, (end - start + pull.longer) / (end - start))
}

export function wantedBy(waits: Waits, pull: Pull): ReadonlyMap<string, Span> {
  const { nodes, held, led } = waits
  const wanted = new Map<string, Span>()
  const all = [...held].map((key) => nodes.get(key)!)
  const first = Math.min(...all.map(({ start }) => start))
  const rate = rateOf(waits, pull)
  const slowly = (start: number) => first + (start - first) * rate

  function heldNow(node: Node): Span {
    const { start, end } = node
    if ("by" in pull) return { start: start + pull.by, end: end + pull.by }
    if (!dips(node)) return { start: slowly(start), end: slowly(start) + (end - start) * rate }
    const lands = Math.max(
      first,
      ...all.flatMap((each) => (!dips(each) && each.end <= start + touch ? [each.end] : [])),
    )
    const now = slowly(lands) + start - lands
    return { start: now, end: now + end - start }
  }

  function goesTo(key: string): Span {
    const node = nodes.get(key)!
    const { start, end, mark } = node
    const known = wanted.get(key)
    if (known !== undefined) return known
    wanted.set(key, { start, end })
    const lead = led.get(key)
    if (held.has(key)) wanted.set(key, heldNow(node))
    else if (lead !== undefined) {
      const refs = node.refs.length === 0 ? [lead] : node.refs
      const [was, now] = [refs.map((ref) => nodes.get(ref)!), refs.map(goesTo)]
      const last = (each: readonly Span[]) => Math.max(...each.map((span) => span.end))
      const soonest = (each: readonly Span[]) => Math.min(...each.map((span) => span.start))
      const isAfter = mark === "after" || start > last(was) - touch
      const by = isAfter ? last(now) - last(was) : soonest(now) - soonest(was)
      wanted.set(key, { start: start + by, end: node.drifts ? end : end + by })
    }
    return wanted.get(key)!
  }

  for (const key of [...held, ...led.keys()]) goesTo(key)
  return wanted
}

function placed<Each extends Timed>(each: Each, by: number): Each {
  const { plus: before = 0, ...rest } = each
  if (markOf(each) === undefined) return { ...each, at: kept(Math.max(0, (each.at ?? 0) + by)) }
  const plus = kept(before + by)
  return (plus === 0 ? rest : { ...rest, plus }) as Each
}

const slowed = (move: Move, rate: number): Move => ({
  ...move,
  ...(move.steps === undefined
    ? { for: kept((move.for ?? 1) * rate) }
    : { steps: move.steps.map((step) => ({ ...step, at: kept(step.at * rate) })) }),
  ...(move.every === undefined ? {} : { every: kept(move.every * rate) }),
})

const eachMove = (moves: Moves, change: (move: Move, key: string, layer: string) => Move): Moves =>
  Object.fromEntries(
    Object.entries(moves).map(([layer, own]) => [
      layer,
      { ...own, moves: own.moves.map((move) => change(move, keyOf({ layer, move: move.id }), layer)) },
    ]),
  )

type Told = Timed & Pick<Move, "for">
function retold<Each extends Told>(stored: Each, now: Told): Each {
  const { at: _at, plus: _plus, for: _for, ...rest } = stored
  const { at, plus, for: long } = now
  return {
    ...rest,
    ...(at === undefined ? {} : { at }),
    ...(plus === undefined ? {} : { plus }),
    ...(long === undefined ? {} : { for: long }),
  } as Each
}
const movedAs = (stored: Move, { every, steps, ...now }: Move): Move => ({
  ...retold(stored, now),
  ...(every === undefined ? {} : { every }),
  ...(stored.steps && { steps: stored.steps.map((step, at) => ({ ...step, at: steps?.[at]?.at ?? step.at })) }),
})

type Looks = NonNullable<Timing["camera"]>
const timed = ({ at, plus, for: long, with: beside, after, before }: Looks[number]) =>
  ({ at, plus, for: long, with: beside, after, before }) as const

const longerLook = (look: Looks[number], rate: number | undefined) =>
  rate === undefined ? {} : { for: kept((look.for ?? 1) * rate) }

type Sounds = NonNullable<Timing["sounds"]>

function soundsBy(nodes: Waits["nodes"], wanted: ReadonlyMap<string, Span>, heard: number): number {
  let [nearest, by] = [touch, 0]
  for (const [key, node] of nodes) {
    const now = wanted.get(key) ?? node
    const isDuring = node.press && heard >= node.start && heard <= node.end
    for (const edge of ["start", "end"] as const) {
      const far = isDuring ? 0 : Math.abs(node[edge] - heard)
      if (far > nearest || (far === nearest && by !== 0)) continue
      nearest = far
      by = now[edge] - node[edge]
    }
  }
  return by
}

export function shiftedBy({ directed: { timing }, all, spansIn }: Shot, waits: Waits, pull: Pull) {
  const { nodes } = waits
  const wanted = wantedBy(waits, pull)
  const rates = new Map(
    [...wanted].flatMap(([key, now]) => {
      const { start, end } = nodes.get(key)!
      const same = Math.abs(now.end - now.start - end + start) <= nearly
      return same ? [] : [[key, Math.max(0, now.end - now.start) / (end - start)]]
    }),
  )
  const startOf = (key: string) => (wanted.get(key) ?? nodes.get(key)!).start
  const isRight = (key: string, start: number) => Math.abs(startOf(key) - start) <= nearly

  let moves = eachMove(all, (move, key) => (rates.has(key) ? slowed(move, rates.get(key)!) : move))
  let spans = spansIn(moves)
  for (let pass = 0; pass < passes; pass += 1) {
    const now = spans
    const wrong = new Set<string>()
    eachMove(moves, (move, key, layer) => {
      if (!isRight(key, now.get(layer)!.get(move.id)!.start)) wrong.add(key)
      return move
    })
    if (wrong.size === 0) break
    moves = eachMove(moves, (move, key, layer) =>
      !wrong.has(key) || nodes.get(key)!.refs.some((ref) => wrong.has(ref))
        ? move
        : placed(move, startOf(key) - now.get(layer)!.get(move.id)!.start),
    )
    spans = spansIn(moves)
  }

  const longer = timing.camera?.map((look, at) => ({ ...look, ...longerLook(look, rates.get(keyOf({ look: at }))) }))
  const starts = longer === undefined ? [] : looksOf({ ...timing, camera: longer }, spans, [])
  const camera = longer?.map((look, at) => {
    const [key, { start }] = [keyOf({ look: at }), starts[at]!]
    return nodes.get(key)!.fixed || isRight(key, start) ? look : placed(look, startOf(key) - start)
  })

  const motion = (stored: Moves): Moves =>
    eachMove(stored, (move, _, layer) => {
      const [was, now] = [all, moves].map((each) => each[layer]?.moves.find(({ id }) => id === move.id))
      return now === undefined || was === now ? move : movedAs(move, now)
    })
  const cameraNow = (stored: Looks | undefined): { camera?: Looks } =>
    (stored && {
      camera: stored.map((look, at) => {
        const [was, now] = [timing.camera?.[at], camera?.[at]]
        return was === undefined || now === undefined || was === now || !sameValue(timed(look), timed(was))
          ? look
          : retold(look, now)
      }),
    }) ||
    {}
  function soundNow(sound: Sounds[number]): Sounds[number] {
    if (sound.at === undefined || markOf(sound) !== undefined) return sound
    const by = soundsBy(nodes, wanted, sound.at + (sound.plus ?? 0))
    return by === 0 ? sound : { ...sound, at: kept(Math.max(0, sound.at + by)) }
  }
  const told = ({ shapes, sounds, ...stored }: Timing): Timing => ({
    ...stored,
    ...(sounds && { sounds: sounds.map(soundNow) }),
    ...cameraNow(stored.camera),
    ...(shapes && {
      shapes: Object.fromEntries(
        Object.entries(shapes).map(([shape, own]) => [shape, { ...own, ...cameraNow(own?.camera) }]),
      ),
    }),
  })
  return { wanted, spans, motion, timing: told }
}
