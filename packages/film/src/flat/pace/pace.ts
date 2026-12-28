import type { Move, Timing } from "@airdesign/doom"
import { looksOf } from "../plan/camera.js"
import { type Directed, textOf } from "../plan/plan.js"
import { pathsIn } from "../plan/stand.js"
import { spreadOf } from "../plan/tracks.js"
import { type Moves, type Spans, spansOf } from "../plan/when.js"
import { type Places, placesIn } from "../see/places.js"
import { type Staged, tellsMore, turnsIn } from "../see/staged.js"
import { clockOf, type Need, type Stretch } from "./clock.js"
import { readingsIn } from "./readings.js"
import { retimedOf } from "./retimed.js"

const seconds = { rest: 0.25, stays: 0.4, ending: 1.5, drift: 2, press: 0.15 } as const
const followed = { least: 0.35, across: 0.6, look: 0.7, count: 0.8, letter: 0.04, slow: 1 } as const
const nearly = 0.01
const quickest = 1.5

const legsIn = ({ steps, back, repeat = 0 }: Move) =>
  Math.max(1, steps?.filter(({ at }) => at > 0).length ?? (back === true ? 2 : 1)) * (1 + repeat)
const travels = ({ steps, back, repeat = 0 }: Move) => steps !== undefined || back === true || repeat > 0

export function followedIn({ plan }: Staged, { paths, placeAt }: Places, inSeconds: (beats: number) => number) {
  return (layer: string, move: Move, { start, end }: Stretch): number => {
    const path = paths.get(layer)
    if (path === undefined) return followed.least
    const poses = [move.from, move.to, ...(move.steps ?? [])]
    if (poses.some((pose) => pose?.typed !== undefined))
      return Math.max(followed.least, textOf(path.at(-1)!).length * followed.letter)
    if (travels(move)) return Math.max(legsIn(move) * followed.least, inSeconds(end - start) / quickest)
    if (poses.some((pose) => (pose?.count ?? pose?.text) !== undefined)) return followed.count
    const [from, to] = [placeAt(layer, start), placeAt(layer, Math.min(end, plan.shot.beats))]
    const far = Math.hypot(to.x + to.w / 2 - from.x - from.w / 2, to.y + to.h / 2 - from.y - from.h / 2)
    return followed.least + followed.across * Math.min(1, far)
  }
}

type Standing = {
  readonly staged: Staged
  readonly places: Places
  readonly spans: Spans
  readonly stored: Timing
}

function busyIn({ staged, places, spans, stored }: Standing, inSeconds: (beats: number) => number) {
  const { directed, plan, played } = staged
  const { own, next } = played
  const needs = followedIn(staged, places, inSeconds)
  const { beats, same, join, plays = {} } = own
  const moves = Object.entries({ ...directed.unseen, ...directed.motion }).flatMap(([layer, { moves: all }]) =>
    all.map((move) => {
      const span = spans.get(layer)!.get(move.id)!
      return { ...span, told: tellsMore(move) || travels(move), needs: needs(layer, move, span) }
    }),
  )
  const cameras = [directed.timing, stored, ...Object.values(stored.shapes ?? {})].map(({ camera }) => camera)
  const looks = [...new Set(cameras)]
    .flatMap((camera) => (camera === undefined ? [] : looksOf({ beats, camera }, spans, [])))
    .flatMap(({ start, end }) => (end > start ? [{ start, end, told: false, needs: followed.look }] : []))
  const isDrift = ({ start, end, told }: (typeof moves)[number]) => !told && inSeconds(end - start) >= seconds.drift
  const pairs = (same?.pairs ?? []).map(({ at = 0, beats: long = same!.beats }) => ({ start: at, end: at + long }))
  const all = [...moves, ...looks]
  const plain = [...turnsIn(plan), ...pairs, ...(join === undefined ? [] : [{ start: 0, end: join.beats / 2 }])]
  return {
    drifts: all.filter(isDrift),
    moves: [...all.filter((each) => !isDrift(each)), ...plain.map((each) => ({ ...each, needs: followed.least }))],
    films: Object.values(plays).map(({ speed = 1 }) => ({ start: 0, end: beats, needs: (beats * speed) / quickest })),
    leaving: next?.join === undefined ? [] : [{ start: (next.join.lasts ?? beats) - next.join.beats / 2, end: beats }],
  }
}

export function paceOf(staged: Staged, bpm: number, closing: boolean, stored: Timing) {
  const { directed, plan } = staged
  const { beats } = plan.shot
  const inBeats = (long: number) => (long * bpm) / 60
  const inSeconds = (long: number) => (long * 60) / bpm
  const places = placesIn({ shot: plan.shot, kept: {} })
  const spans = spansOf({ ...directed.unseen, ...directed.motion }, spreadOf(pathsIn(directed.layers)), [])
  const { drifts, moves, films, leaving } = busyIn({ staged, places, spans, stored }, inSeconds)
  const within = ({ start, end }: Stretch): Stretch => ({ start: Math.max(0, start), end: Math.min(beats, end) })
  const least = <Each extends Stretch>(all: readonly Each[], long: (each: Each) => number): readonly Need[] =>
    all.map((each) => ({ over: [within(each)], beats: long(each) }))
  const longEnough = ({ start, end, needs }: (typeof moves)[number]) =>
    inBeats(end - start >= inBeats(followed.slow) - nearly ? Math.max(followed.slow, needs) : needs)
  const answered = plan.presses.map(({ at }) => ({
    start: at - inBeats(seconds.press),
    end: at + inBeats(seconds.press),
  }))
  const read = readingsIn(staged, places, bpm)
  const { clockFor, ...room } = clockOf({
    beats,
    busy: [...moves, ...films],
    slow: drifts,
    fixed: leaving,
    needs: [
      ...least(moves, longEnough),
      ...least(drifts, longEnough),
      ...least(films, ({ needs }) => needs),
      ...least(answered, ({ start, end }) => end - start),
      ...read.map(({ over, seconds: long }) => ({ over, beats: inBeats(long) })),
    ],
    rest: inBeats(seconds.rest),
    ending: inBeats(closing ? seconds.ending : seconds.stays),
  })

  function retimed(wanted: number) {
    const { motionOf, timingOf } = retimedOf(spans, clockFor(wanted), plan.shot.sounds)
    return {
      motion: (motion: Moves) => motionOf(motion, beats / Math.min(beats, wanted)),
      timing: (timing: Directed["timing"]) => timingOf(timing, wanted),
    }
  }

  return { ...room, beats, clockFor, retimed }
}
