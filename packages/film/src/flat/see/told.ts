import type { Move } from "@airdesign/doom"
import type { Fault } from "../plan/when.js"
import type { Cue, FlatShot } from "../shot.js"
import { lastBeat } from "./beats.js"
import { type Brief, briefsIn } from "./brief.js"
import { type Covered, coveredIn } from "./covered.js"
import { type Places, placesIn, staysIn } from "./places.js"
import { turnsIn, type Staged } from "./staged.js"
import { nearerIn, usedIn } from "./framing.js"
import { type Over, oversIn } from "./over.js"
import { platesIn } from "./plates.js"
import { type Cut, cutsIn } from "./cut.js"
import { shownIn } from "./shown.js"
import { type Small, smallIn } from "./small.js"
import { type Stray, straysIn } from "./stray.js"
import { type Framed, type Jump, jumpsInto, readIn, type Short, shortsIn, smallestIn, touching } from "./words.js"

type Play = { readonly layer: string; readonly start: number; readonly end: number; readonly press?: true }
type Sound = Pick<Cue, "at" | "sound" | "layer" | "move" | "by"> & { readonly end?: number }
export type ToldShot = {
  readonly id: string
  readonly faults: readonly Fault[]
  readonly carried?: number
  readonly stays?: number
  readonly join?: string
  readonly jumps: readonly Jump[]
  readonly idle: readonly number[]
  readonly briefs: readonly Brief[]
  readonly short: readonly Short[]
  readonly overs: readonly Over[]
  readonly covered?: Covered
  readonly strays: readonly Stray[]
  readonly edges: readonly string[]
  readonly small?: Small
  readonly cut?: Cut
  readonly framed: readonly Framed[]
  readonly used: number
  readonly smallest: number
  readonly nearer: number
  readonly tallest: number
  readonly speaks: boolean
  readonly plays: readonly Play[]
  readonly sounds: readonly Sound[]
}

const effect = { within: 1, sooner: 0.5 } as const
const gestures: ReadonlySet<string> = new Set([
  ...["at", "feel", "on", "place"],
  ...["x", "y", "scale", "scaleX", "scaleY", "rotate", "lift"],
])
const onlyGives = ({ from, to, steps = [] }: Move) =>
  [from, to, ...steps].every((pose) => Object.keys(pose ?? {}).every((key) => gestures.has(key)))

function idleIn({ directed, plan }: Staged, joined: boolean): readonly number[] {
  const { shot, spans, presses } = plan
  const looks = [...plan.looks, ...turnsIn(plan)]
  return presses.flatMap(({ at, by, on, move: pressing }) => {
    const answers = Object.entries(directed.motion).flatMap(([layer, { moves }]) =>
      moves.flatMap((move) => {
        if (layer === by && move.id === pressing) return by === on && !onlyGives(move) ? [{ start: at, end: at }] : []
        const gives = layer === on && move.back === true && onlyGives(move)
        return (layer === by && by !== on) || gives ? [] : [spans.get(layer)!.get(move.id)!]
      }),
    )
    const answered = [...answers, ...looks].some(
      ({ start, end }) =>
        start <= at + effect.within && start >= at - effect.sooner && end >= at - (end > start ? 0 : lastBeat),
    )
    return answered || (joined && shot.beats <= at + effect.within) ? [] : [at]
  })
}

function playsIn({ plan: { spans, presses } }: Staged): readonly Play[] {
  const all = [...spans].flatMap(([layer, own]) =>
    [...own].map(([id, { start, end }]): Play => {
      const press = presses.some(({ by, move }) => by === layer && move === id)
      return { layer, start, end, ...(press ? { press } : {}) }
    }),
  )
  return all.toSorted((one, other) => one.start - other.start || one.end - other.end)
}

const soundsIn = ({ sounds = [] }: FlatShot): readonly Sound[] =>
  sounds.map(({ at, sound, layer, move, by, each }) => ({
    at,
    sound,
    ...(layer === undefined ? {} : { layer }),
    ...(move === undefined ? {} : { move }),
    ...(by === undefined ? {} : { by }),
    ...(each === undefined ? {} : { end: each.at(-1)!.at }),
  }))

type Told = {
  readonly staged: Staged
  readonly reads: ReturnType<typeof readIn>
  readonly overs: readonly Over[]
  readonly covered?: Covered
  readonly strays: readonly Stray[]
  readonly small?: Small
  readonly cut?: Cut
  readonly into?: { readonly pair: readonly [Places, Places]; readonly stays: ReturnType<typeof staysIn> }
}

export function toldOf(
  staged: readonly (Staged | undefined)[],
  bpm: number,
  shots: readonly number[],
  stills: ReadonlyMap<string, readonly { readonly start: number; readonly end: number }[]> = new Map(),
): readonly ToldShot[] {
  const alone = new Map<Staged, Places>()
  const aloneIn = (each: Staged) => {
    const held = alone.get(each) ?? placesIn({ shot: each.plan.shot, kept: {} })
    alone.set(each, held)
    return held
  }
  const film = staged.map((each): Told | undefined => {
    if (each === undefined) return undefined
    const { before } = each
    const places = placesIn(each.played)
    const reads = readIn(each, places, aloneIn(each), bpm)
    const plates = platesIn(each, places)
    const overs = oversIn(plates, places, aloneIn(each), bpm)
    const covered = coveredIn(plates, each.plan, { places, own: aloneIn(each), bpm })
    const strays = straysIn(each, places, aloneIn(each), bpm)
    const { id, size } = each.plan.shot
    const [shown, still] = [shownIn(plates, places, aloneIn(each)), stills.get(id) ?? []]
    const said = { turns: each.turns, wide: size.w, bpm }
    const [small, cut] = [smallIn(shown, still, said), cutsIn(shown, still, said)]
    const seen = {
      staged: each,
      reads,
      overs,
      strays,
      ...(covered && { covered }),
      ...(small && { small }),
      ...(cut && { cut }),
    }
    if (before === undefined) return seen
    const pair = [aloneIn(each), aloneIn(before)] as const
    return { ...seen, into: { pair, stays: staysIn(...pair) } }
  })
  const { w = 16, h = 9 } = staged.find((each) => each !== undefined)?.plan.shot.size ?? {}
  const { shorts, framed } = shortsIn(film, h / w)
  const cutsTo = (at: number): Places | undefined => {
    const next = staged[at + 1]
    const { same, join } = next?.plan.shot ?? {}
    return next === undefined || (same ?? join) !== undefined ? undefined : aloneIn(next)
  }
  return shots.flatMap((at) => {
    const each = film[at]
    if (each === undefined) return []
    const { reads, overs, covered, strays, small, cut, into } = each
    const { plan, played, before } = each.staged
    const { own } = played
    return [
      {
        id: own.id,
        faults: plan.faults,
        ...(into === undefined ? {} : { carried: own.same?.pairs.length ?? 0, stays: into.stays.size }),
        ...(own.join === undefined ? {} : { join: own.join.how }),
        jumps: into === undefined ? [] : jumpsInto(each.staged, before!, into.pair, into.stays),
        idle: idleIn(each.staged, at < staged.length - 1),
        briefs: briefsIn(each.staged, aloneIn(each.staged), bpm, cutsTo(at)),
        short: shorts[at]!,
        overs,
        ...(covered && { covered }),
        strays,
        edges: touching(reads),
        ...(small && { small }),
        ...(cut && { cut }),
        framed: framed[at]!,
        nearer: nearerIn(aloneIn(each.staged)),
        used: usedIn(aloneIn(each.staged)),
        smallest: smallestIn(reads),
        tallest: Math.max(0, ...[...reads.values()].map(({ high }) => high)),
        speaks: reads.size > 0,
        plays: playsIn(each.staged),
        sounds: soundsIn(plan.shot),
      },
    ]
  })
}
