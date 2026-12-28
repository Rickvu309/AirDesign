import * as doom from "@airdesign/doom"
import { asPlayed } from "../../film.js"
import { givenOf, isSilent } from "../plan/given.js"
import { type Directed, type Plan, planOf } from "../plan/plan.js"
import { pathsIn } from "../plan/stand.js"
import { type Played, playedOf } from "../played.js"
import type { FlatShot } from "../shot.js"

const fps = 60

type Stretch = { readonly start: number; readonly end: number }

export type Staged = {
  readonly directed: Directed
  readonly plan: Plan
  readonly played: Played
  readonly stirs: readonly Stretch[]
  readonly tells: readonly Stretch[]
  readonly turns: readonly number[]
  readonly before: Staged | undefined
}

export function directedOf(
  fold: doom.Doom,
  slide: doom.NodeId,
  layers: readonly doom.Resolved[],
): Directed | undefined {
  const timing = doom.propOf(fold.nodes.get(slide), "timing")
  if (timing === undefined) return undefined
  const { theme, size } = doom.deckOf(fold)
  const drawn = pathsIn(layers)
  const band = fold.bands?.get(slide)
  const within = doom.descendantsOf(fold, slide)
  const said = <Value>(read: (node: doom.Node) => Value | undefined, seen = true): Record<string, Value> =>
    Object.fromEntries(
      within.flatMap((node) => {
        const value = drawn.has(node.id) === seen ? read(node) : undefined
        return value === undefined ? [] : [[node.id, value]]
      }),
    )
  return {
    id: slide,
    size: { w: size.w, h: size.h },
    ground: doom.slideBackground(fold, slide)[0] ?? null,
    layers,
    timing,
    ...(band === undefined ? {} : { band }),
    motion: said((node) => doom.propOf(node, "motion")),
    unseen: said((node) => doom.beatsAlone(fold, node), false),
    names: said((node) => doom.propOf(node, "name")),
    color: (color) => doom.resolveColor(color, theme),
  }
}

export const tellsMore = ({ from, to, steps = [] }: doom.Move) =>
  [from, to, ...steps].some((pose) => (pose?.typed ?? pose?.count ?? pose?.text) !== undefined)

export const looksIn = ({ looks }: Plan) => looks.filter(({ start, end }) => end > start)

const ringLasts = 2

const movingIn = ({ shot: { ground } }: Plan) => (ground?.kind === "moving" ? ground : undefined)

export const turnsIn = (plan: Plan): readonly Stretch[] =>
  (movingIn(plan)?.turns ?? []).map(({ at, beats }) => ({ start: at, end: at + beats }))

const wavesIn = (plan: Plan): readonly Stretch[] =>
  (movingIn(plan)?.waves ?? []).map(({ at }) => ({ start: at, end: at + ringLasts }))

function united(all: readonly Stretch[], beats: number): readonly Stretch[] {
  const joined: { start: number; end: number }[] = []
  for (const { start, end: last } of all.toSorted((one, other) => one.start - other.start)) {
    const [end, before] = [Math.min(beats, last), joined.at(-1)]
    if (end <= start) continue
    if (before === undefined || start > before.end) joined.push({ start, end })
    else before.end = Math.max(before.end, end)
  }
  return joined
}

function stirsIn(directed: Directed, plan: Plan, { own, next }: Played): Pick<Staged, "stirs" | "tells" | "turns"> {
  const { beats, same, join, plays = {} } = own
  const moves = Object.entries(directed.motion).flatMap(([layer, motion]) =>
    motion.moves.map((move) => ({ ...plan.spans.get(layer)!.get(move.id)!, words: tellsMore(move) })),
  )
  const pairs = (same?.pairs ?? []).map(({ at = 0, beats: long = same!.beats }) => ({ start: at, end: at + long }))
  const joins = [
    ...(join === undefined ? [] : [{ start: 0, end: join.beats / 2 }]),
    ...(next?.join === undefined ? [] : [{ start: (next.join.lasts ?? beats) - next.join.beats / 2, end: beats }]),
  ]
  const films = Object.keys(plays).length === 0 ? [] : [{ start: 0, end: beats }]
  const cuts = [...moves, ...plan.looks, ...turnsIn(plan)].flatMap(({ start, end }) => (end > start ? [] : [start]))
  return {
    turns: [...new Set(cuts)].filter((at) => at > 0 && at < beats),
    stirs: united(
      [...moves, ...looksIn(plan), ...turnsIn(plan), ...wavesIn(plan), ...pairs, ...joins, ...films],
      beats,
    ),
    tells: united(
      moves.filter(({ words }) => words),
      beats,
    ),
  }
}

export const ringsIn = ({ motion, timing }: Directed) =>
  timing.sounds?.some(({ play, loud }) => play === "name" && loud !== 0) === true ||
  Object.values(motion).some(({ moves }) =>
    moves.some((move) => givenOf(move).play === "name" && !isSilent(givenOf(move))),
  )

export function stagedOf(film: readonly (Directed | undefined)[], bpm: number): readonly (Staged | undefined)[] {
  const rings = film.slice(0, -1).some((shot) => shot !== undefined && ringsIn(shot))
  const plans = film.map((directed, at) => directed && planOf(directed, film[at - 1], !rings && at === film.length - 1))
  const staged: (Staged | undefined)[] = []
  for (const [at, directed] of film.entries()) {
    const plan = plans[at]
    if (directed === undefined || plan === undefined) {
      staged.push(undefined)
      continue
    }
    const first = plans.slice(0, at).lastIndexOf(undefined) + 1
    const gap = plans.indexOf(undefined, at)
    const shots = plans.slice(first, gap < 0 ? plans.length : gap).map((each) => each!.shot)
    const played = playedOf(asPlayed({ bpm, fps, shots }, plan.shot) as FlatShot)
    const wanted = plan.shot.join !== undefined && played.own.join === undefined && at > first
    const told = wanted ? { ...plan, faults: [...plan.faults, { why: "no-room", layer: "" } as const] } : plan
    staged.push({ directed, plan: told, played, ...stirsIn(directed, plan, played), before: staged[at - 1] })
  }
  return staged
}
