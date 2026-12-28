import { type Move, numberFormOf, type Resolved, type Timing } from "@airdesign/doom"
import type { Mover } from "../motion.js"
import type { Carry, Cue, FlatShot } from "../shot.js"
import { writtenIn } from "../type/letters.js"
import { shownBy, typedShares } from "../type/typed.js"
import type { Look } from "./camera.js"
import { addedOf, arriving, flownOf, givenOf, isSilent, joinedOf, strongOf, tuned } from "./given.js"
import { nameIn } from "./name.js"
import { rowKey, runsOf } from "./runs.js"
import {
  between,
  comes,
  isSlow,
  kept,
  placed,
  ratio,
  says,
  shifts,
  sizeOf,
  type Spot,
  spotsOf,
  type Travel,
} from "./spots.js"
import { pathsIn, whereIn } from "./stand.js"
import { charsOf, pieceOf } from "./text.js"
import type { Moves, Span, Spans } from "./when.js"

type Heard = Parameters<typeof spotsOf>[0] & {
  readonly motion: Moves
  readonly spans: Spans
  readonly mover: Mover
  readonly presses: readonly { readonly at: number; readonly by: string; readonly on: string; readonly move: number }[]
  readonly carry?: Carry | undefined
  readonly before?: { readonly layers: readonly Resolved[]; readonly beats: number } | undefined
  readonly join?: FlatShot["join"]
  readonly timing: Timing
  readonly looks: readonly Look[]
  readonly closing: boolean
}
type Found = Cue & { readonly muted?: true; readonly added?: true }

const far = { child: 0.015, layer: 0.06, away: 0.15, camera: 0.25 } as const
const grown = { layer: 1.4, new: 0.35 } as const
const fell = 0.05
const tiny = { pointer: 0.012, seen: 0.0008 } as const
const longest = 1.5
const together = 2
const broad = 0.4
const huge = 0.08
const beside = { beats: 0.15, own: 0.25, press: 0.08, pop: 0.25, name: 0.35, place: 0.12 } as const
const gaps = { keys: 0.09, tick: 0.12, child: 0.06 } as const
const most = 32
const frame = 0.02
const opens = 0.945
const solid = 0.1

function spaced<Each extends { readonly at: number }>(all: readonly Each[], gap: number): readonly Each[] {
  let last = -Infinity
  return all.filter(({ at }) => {
    if (at - last < gap) return false
    last = at
    return true
  })
}

const speaks = ({ text, children }: Resolved): boolean => text !== null || children.some(speaks)
const areaOf = ({ wide, high }: Spot) => wide * high
const weight = ({ wide, high }: Spot, way: number) =>
  kept(0.3 + 0.7 * Math.sqrt(kept(wide) * kept(high)) + 0.5 * way, 0.3, 1)

export function cuesOf(heard: Heard): readonly Cue[] {
  const { shot, motion, paths, spans, mover, presses, camera, carry, before, closing, timing } = heard
  const spots = spotsOf(heard)
  const { sighted, spotOf, stirsOf, travelsOf, rolledOf, lineOf } = spots

  const runs = runsOf(motion)
  const pointers = new Set(
    presses.flatMap(({ at, by, on, move }) => {
      if (motion[by]!.moves.some((own) => own.id === move && own.press === "own")) return []
      const there = spotOf(by, at)
      if (by !== on || there === undefined) return [by]
      const earlier = motion[by]!.moves.map(({ id }) => spans.get(by)!.get(id)!.start).filter((start) => start < at)
      const comes = earlier.some((start) => between(spotOf(by, start, sighted(null, at))!, there) >= far.child)
      return areaOf(there) < tiny.pointer && (comes || !speaks(paths.get(by)!.at(-1)!)) ? [by] : []
    }),
  )
  const rides = (layer: string, { from }: Move) =>
    from?.as !== undefined && carry?.pairs.some((pair) => pair.to === layer && pair.from === from.as) === true

  function typed(layer: string, node: Resolved, move: Move, { start, end }: Span): readonly Cue[] {
    if (node.text === null) return []
    const piece = move.part && pieceOf(charsOf(node), move.part)
    const letters = writtenIn(node.text).letters.filter(
      ({ start: at }) => piece === undefined || (at >= piece.start && at < piece.end),
    )
    const shares = typedShares(letters)
    const typing = (beat: number) =>
      mover.type(layer).reduce((held, { now }) => held * now(0, 1, beat).typed, mover.now(layer, beat).typed)
    const each: { at: number; low?: true }[] = []
    let shown = shownBy(shares, typing(start))
    for (let beat = start; beat <= end + frame; beat += frame) {
      const next = shownBy(shares, typing(beat))
      if (next !== shown) each.push({ at: beat, ...(letters[next - 1]?.text.trim() === "" ? { low: true } : {}) })
      shown = next
    }
    const spot = spotOf(layer, end)
    return each.length === 0
      ? []
      : [{ at: each[0]!.at, sound: "keys", loud: 0.6, ...(spot && placed(spot)), each: spaced(each, gaps.keys) }]
  }

  function counted(layer: string, node: Resolved, { start, end }: Span): readonly Cue[] {
    const [from, to] = [mover.now(layer, start).count, mover.now(layer, end).count]
    if (from === undefined || to === undefined || from === to) return []
    const last = 0.5 / 10 ** (numberFormOf(charsOf(node))?.places ?? 0)
    const count = Math.min(24, Math.max(4, Math.round((end - start) * 6)))
    const each: { at: number }[] = []
    let [ends, next] = [end, 1]
    for (let at = start; at <= end; at += frame) {
      const now = mover.now(layer, at).count ?? to
      if (Math.abs(now - to) < last) {
        ends = at
        break
      }
      const past = (now - from) / (to - from)
      if (past * count < next) continue
      next = Math.floor(past * count) + 1
      each.push({ at })
    }
    const spot = spotOf(layer, end)
    const place = spot === undefined ? {} : placed(spot)
    const ticks = { at: each[0]?.at ?? ends, sound: "tick", loud: 0.5, ...place, each: spaced(each, gaps.tick) }
    return [...(each.length === 0 ? [] : [ticks]), { at: ends, sound: "ding", loud: 0.7, ...place }]
  }

  function rows(found: readonly Travel[]): readonly Cue[] {
    const landed = found
      .filter(({ to, way, grows, slow }) => to.seen && !slow && (way >= far.child || grows >= grown.layer))
      .toSorted((one, other) => one.at - other.at)
    const gone = found
      .filter(({ from, to, way }) => from.seen && !to.seen && way >= far.away)
      .toSorted((one, other) => one.start - other.start)
    const cues: Cue[] = []
    if (landed.length > 0) {
      const each = spaced(landed, gaps.child).map(({ at }) => ({ at }))
      const middle = placed(landed[Math.floor(landed.length / 2)]!.to)
      cues.push({ at: each[0]!.at, sound: "land", loud: 0.45, ...middle, each })
    }
    const [first] = gone
    if (first !== undefined) {
      const long = Math.min(longest, Math.max(...gone.map(({ end }) => end)) - first.start)
      cues.push({ at: first.start, sound: "swish", loud: 0.4, ...placed(first.from), long })
    }
    return cues
  }

  function went(
    layer: string,
    { back }: Move,
    { start, at, end, from, to, way, grows, slow, crosses, passes }: Travel,
  ) {
    const long = Math.min(longest, end - start)
    const swish = (loud: number, spot: Spot): Cue => ({ at: start, sound: "swish", loud, ...placed(spot), long })
    if (!crosses || Math.max(areaOf(from), areaOf(to)) < tiny.seen) return []
    if (back === true && way < far.away && grows < grown.layer) return []
    if (slow && (way >= far.layer || grows >= grown.layer)) return []
    if (!to.seen) return way >= far.away ? [swish(weight(from, way) * 0.7, from)] : []
    const [lifted, lift] = [mover.now(layer, start).lift, mover.now(layer, end).lift]
    if (lifted - lift >= fell) return [{ at: end, sound: "drop", loud: kept(weight(to, 0.6), 0.7), ...placed(to) }]
    if (lift >= fell) return way < far.away ? [] : [swish(0.3, to)]
    const pop = (loud: number): Cue => ({ at: start, sound: "pop", loud, ...placed(to) })
    if (way < far.layer && sizeOf(from) < sizeOf(to) * grown.new)
      return sizeOf(to) >= broad ? [swish(0.6, to)] : [pop(weight(to, 0))]
    if (way < far.layer && grows < grown.layer)
      return !from.seen && end - start <= 1 && scaleAt(layer, start) < scaleAt(layer, end) * opens
        ? [pop(weight(to, 0) * 0.6)]
        : []
    if (passes === true) return []
    const flight = Math.min(longest, at - start)
    const flies = way >= 0.3 && flight > 0.3 ? { long: flight } : {}
    return [{ at, sound: "land", loud: weight(to, way), ...placed(to), ...flies }]
  }

  function scaleAt(layer: string, beat: number) {
    const { scale, scaleX, scaleY } = mover.now(layer, beat)
    return scale * Math.sqrt(scaleX * scaleY)
  }

  function rolled(layer: string, { start, end }: Span): readonly Cue[] {
    const way = rolledOf(layer, { start, end })
    const spot = spotOf(layer, end)
    if (spot?.seen !== true || way < far.layer || isSlow(way, end - start)) return []
    return [{ at: start, sound: "swish", loud: 0.35, ...placed(spot), long: Math.min(longest, end - start) }]
  }

  function pieces(layer: string, move: Move, { start, end }: Span): readonly Cue[] {
    const spot = spotOf(layer, end)
    const from = move.from ?? move.steps?.[0]
    if (spot?.seen !== true || from === undefined) return []
    const line = lineOf(layer, end)
    if (line === 0 ? sizeOf(spot) < solid : line < huge) return []
    if (!comes.some((key) => Object.hasOwn(from, key))) return []
    return [{ at: start + Math.min(1, end - start) * 0.6, sound: "land", loud: 0.4, ...placed(spot) }]
  }

  function usual(layer: string, move: Move, span: Span): readonly Cue[] {
    const press = presses.find((each) => each.by === layer && each.move === move.id)
    if (press !== undefined) {
      const spot = spotOf(press.on, press.at)
      const at = span.start < shot.beats ? Math.min(press.at, shot.beats - frame) : press.at
      return [{ at, sound: "click", loud: 1, ...(spot && placed(spot)) }]
    }
    const node = paths.get(layer)?.at(-1)
    if (node === undefined || span.end <= span.start) return []
    if (says(move, ["typed"])) return typed(layer, node, move, span)
    if (says(move, ["count"])) return counted(layer, node, span)
    if (pointers.has(layer)) return []
    if (rides(layer, move)) return carried(layer, move)
    if (move.by === "child") return rows(node.children.slice(0, most).flatMap(({ id }) => stirsOf(id, span)))
    if (move.by !== undefined || move.part !== undefined || says(move, ["mask", "reveal"]))
      return pieces(layer, move, span)
    if (says(move, ["scroll"])) return rolled(layer, span)
    if (!says(move, shifts) || runs.tied.has(rowKey(layer, move.id))) return []
    const run = runs.rows.get(rowKey(layer, move.id))
    if (run !== undefined)
      return rows(run.slice(0, most).flatMap((row) => stirsOf(row.layer, spans.get(row.layer)!.get(row.move)!)))
    return travelsOf(layer, move, span).flatMap((travel) => went(layer, move, travel))
  }

  function arrivalOf(layer: string, move: Move, span: Span): number {
    const pieces = move.by !== undefined || move.part !== undefined || says(move, ["mask"])
    const last = pieces || !says(move, shifts) ? undefined : travelsOf(layer, move, span).at(-1)
    return last !== undefined && last.way > 1e-3 ? last.at : span.start + Math.min(1, span.end - span.start) * 0.6
  }

  function heardIn(layer: string, move: Move): readonly Found[] {
    const span = spans.get(layer)!.get(move.id)!
    const own = usual(layer, move, span)
    const mine = { layer, move: move.id }
    const given = givenOf(move)
    const { play } = given
    if (isSilent(given)) return own.map((cue) => ({ ...cue, ...mine, muted: true }))
    if (play === undefined) return own.map((cue) => ({ ...cue, ...mine }))
    const same = own.filter(({ sound }) => sound === play)
    if (same.length > 0) return same.map((cue) => ({ ...cue, ...mine }))
    const loud = strongOf(play)
    const [main] = own.toSorted((one, other) => other.loud - one.loud)
    if (main !== undefined && main.sound === "land") return [{ ...main, loud, ...mine, sound: play }]
    const late = arriving.has(play) ? arrivalOf(layer, move, span) : span.start
    const at = main?.at ?? late
    const spot = spotOf(layer, at)
    return [{ at, sound: play, loud, ...(spot && placed(spot)), ...mine }]
  }

  function aired(from: number, to: number) {
    const [one, other] = [sighted(null, from), sighted(null, to)]
    const way = Math.hypot(other.x - one.x, other.y - one.y) / Math.min(one.w, other.w)
    const travel = way + Math.abs(Math.log(other.w / one.w))
    if (travel < far.camera || isSlow(travel, to - from)) return undefined
    const pan = kept((other.x - one.x) / shot.size.w, -0.5, 0.5)
    return { loud: kept(0.25 + (0.3 * travel) / (to - from), 0.25, 0.8), pan }
  }

  function brought({ from, to, at = 0, beats = carry!.beats }: Carry["pairs"][number]) {
    if (before === undefined) return []
    const sight = sighted(null, at + beats)
    const [one, other] = [spotOf(from, 0, sight, theirs), spotOf(to, at + beats, sight)]
    if (one === undefined || other === undefined || !other.seen) return []
    const way = between(one, other)
    if (way < far.layer && ratio(sizeOf(one), sizeOf(other)) < grown.layer) return []
    const land = { sound: "land", loud: weight(other, way) * 0.8, long: beats * 0.8, ...placed(other) }
    return [{ to, way, cue: { at: at + beats * 0.8, ...land } }]
  }

  function carried(layer: string, { from }: Move): readonly Cue[] {
    const pairs = carry!.pairs.filter((pair) => pair.to === layer && pair.from === from?.as)
    return pairs.flatMap((pair) => brought(pair).map(({ cue }) => cue))
  }

  function joined(): readonly Cue[] {
    const { join } = heard
    if (before === undefined || (join === undefined && carry === undefined)) return []
    if (join !== undefined && join.how !== "fade") {
      const beats = Math.min(join.beats, before.beats, shot.beats)
      return [{ at: -beats / 2, sound: "swish", loud: 0.6, long: beats, by: "join" }]
    }
    const named = (layer: string, from: string) => motion[layer]?.moves.some((move) => move.from?.as === from) === true
    return (carry?.pairs ?? [])
      .filter(({ from, to }) => !named(to, from) && !pointers.has(to))
      .flatMap((pair) => brought(pair))
      .toSorted((one, other) => other.way - one.way)
      .slice(0, 1)
      .map(({ to, cue }) => ({ ...cue, layer: to, by: "join" as const }))
  }

  function alone(cues: readonly Found[]): readonly Found[] {
    const said = ({ layer, move, sound, added, muted }: Found) =>
      added === true ||
      (muted !== true &&
        layer !== undefined &&
        motion[layer]?.moves.some((own) => own.id === move && givenOf(own).play === sound) === true)
    const rank = (cue: Found) => (cue.sound === "name" ? 2 : Number(said(cue)))
    const louder = cues.toSorted((one, other) => rank(other) - rank(one) || other.loud - one.loud)
    const held: Found[] = []
    for (const cue of louder) {
      const { at, sound, layer, pan = 0, up = 0.5 } = cue
      const crowd = held.filter(
        (other) =>
          other.sound === sound && other.muted !== true && !said(other) && Math.abs(other.at - at) < beside.beats,
      )
      const covered = held.some((other) => {
        const near = Math.abs(other.at - at)
        if (other.sound !== sound) return other.sound === "name" && sound === "land" && near < beside.name
        if (sound === "click") return near < beside.press
        if (other.layer === layer && layer !== undefined && near < beside.own) return true
        const close = Math.hypot((other.pan ?? 0) - pan, (other.up ?? 0.5) - up) < beside.place
        if ((other.muted === true && other.by === undefined) || said(other))
          return near < beside.beats && close && cue.by === undefined
        return sound === "pop" ? near < beside.pop : near < beside.beats && (sound === "swish" || close)
      })
      if (said(cue) || (!covered && !(sound === "land" && crowd.length >= together))) held.push(cue)
    }
    return held
  }

  function named(cues: readonly Found[]): readonly Found[] {
    if (cues.some(({ sound }) => sound === "name")) return cues
    const name = nameIn({ ...heard, ...spots, cues })
    if (name === undefined) return cues
    const bell = { at: name.at, sound: "name", loud: 1 }
    const { layer, move } = name
    if (move === undefined) return sound === "none" ? cues : [...cues, { ...bell, layer }]
    if (givenOf(move).play !== undefined || isSilent(givenOf(move))) return cues
    const mine = (cue: Cue) => cue.layer === layer && cue.move === move.id && cue.sound !== "keys"
    return [...cues.filter((cue) => !mine(cue)), { ...bell, layer, move: move.id }]
  }

  const within = ({ each, ...cue }: Cue): Cue =>
    each === undefined ? cue : { ...cue, each: each.filter(({ at }) => at < shot.beats) }

  const theirs = whereIn(pathsIn(before?.layers ?? []))
  const moves = Object.entries(motion).flatMap(([layer, own]) => own.moves.flatMap((move) => heardIn(layer, move)))
  const { sound, sounds = [], join } = timing
  const asked: Cue[] = sound === undefined || sound === "none" ? [] : [{ at: 0, sound, loud: 1, by: "shot" }]
  const shown = Object.fromEntries(Object.entries(motion).filter(([layer]) => paths.has(layer)))
  const placedAt = (layer: string, beat: number) => {
    const spot = spotOf(layer, beat)
    return spot === undefined ? {} : placed(spot)
  }
  const added = addedOf(sounds, shown, spans, placedAt).map((cue) => ({ ...cue, added: true as const }))
  const looks = heard.looks.filter((look) => sound !== "none" || look.sound !== undefined)
  const flown = flownOf(camera, looks, sound === "none" ? () => undefined : aired)
  const silent = before === undefined || (sound !== undefined && (join?.sound ?? "none") === "none")
  const crossed = silent ? [] : joinedOf(joined(), join?.sound)
  const cues: readonly Found[] = [...asked, ...added, ...moves, ...flown, ...crossed]
  const given = ({ layer, move }: Cue) => motion[layer ?? ""]?.moves.find(({ id }) => id === move)
  return alone(closing ? named(cues) : cues)
    .map((cue) => tuned(givenOf(given(cue) ?? {}))(cue))
    .flatMap(({ muted, added: _, ...cue }) =>
      muted === true || cue.loud <= 0 || cue.at >= shot.beats ? [] : [within(cue)],
    )
    .toSorted((one, other) => one.at - other.at)
}
