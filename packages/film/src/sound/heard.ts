import {
  actedBeats,
  type CameraFrame,
  type Film,
  type FilmShot,
  framesIn,
  isFlat,
  lengthOf,
  type Move,
  seenAt,
  type Shot,
  type Song,
} from "../film.js"
import type { Cue, FlatShot } from "../flat/shot.js"
import { radians } from "../pose/numbers.js"
import { accentsOf, landingOf } from "../pose/timing.js"

type Gesture = "still" | "spin" | "flip" | "wave" | "double" | "burst" | "gather" | "drop"

const gestures: Readonly<Record<Move, Gesture>> = {
  still: "still",
  float: "still",
  wake: "still",
  roll: "still",
  melt: "still",
  open: "still",
  orbit: "still",
  turn: "still",
  spin: "spin",
  flip: "flip",
  hop: "flip",
  wave: "wave",
  chase: "wave",
  beat: "wave",
  shake: "flip",
  double: "double",
  burst: "burst",
  out: "burst",
  back: "burst",
  gather: "gather",
  assemble: "gather",
  drop: "drop",
}

export type Moment = {
  readonly id: string
  readonly from: number
  readonly beats: number
  readonly many: number
  readonly move: Move
  readonly gesture: Gesture
  readonly amount: number
  readonly every: number
  readonly accents: readonly number[]
  readonly landing: number | null
  readonly sound: string
  readonly ease: Shot["camera"]["ease"]
  readonly travel: number
  readonly turns: number
  readonly strong: boolean
  readonly cues?: readonly Cue[]
  readonly bed?: number
}

export type Heard = {
  readonly bpm: number
  readonly key: number
  readonly music: string
  readonly seconds: number
  readonly late: number
  readonly end: number
  readonly song?: Song
  readonly shots: readonly [Moment, ...Moment[]]
}

function travelOf(a: CameraFrame, b: CameraFrame): number {
  const far = Math.max(0.1, (a.far + b.far) / 2)
  const mm = Math.max(1, (a.mm + b.mm) / 2)
  return Math.hypot(
    (b.az - a.az) * radians * Math.cos(((a.el + b.el) / 2) * radians),
    (b.el - a.el) * radians,
    (1.4 * (b.far - a.far)) / far,
    (b.x - a.x) / far,
    (b.y - a.y) / far,
    (0.8 * (b.mm - a.mm)) / mm,
    0.6 * (b.roll - a.roll) * radians,
  )
}

type Drafted = Omit<Moment, "strong"> & { readonly worded: boolean }

const flatMoment = ({ id, beats, sounds = [], bed }: FlatShot, from: number): Drafted => ({
  id,
  from,
  beats,
  many: 1,
  move: "still",
  gesture: "still",
  amount: 0,
  every: 0,
  accents: [],
  landing: null,
  sound: "none",
  ease: "glide",
  travel: 0,
  turns: 0,
  worded: false,
  cues: sounds,
  ...(bed === undefined ? {} : { bed }),
})

function momentOf(shot: FilmShot, from: number, sound: string): Drafted {
  if (isFlat(shot)) return flatMoment(shot, from)
  const [lead] = shot.actors
  const { how, amount, every } = lead.move
  const last = shot.thaw === undefined ? (shot.freeze ?? shot.beats) : shot.beats
  const starts = (beat: number) => (beat === shot.freeze ? (shot.thaw ?? Infinity) : seenAt(shot, beat))
  const moving = { move: lead.move, beats: Math.max(0.25, actedBeats(shot) - lead.at) }
  const accents = accentsOf(moving)
    .map((beat) => starts(beat + lead.at))
    .filter((beat) => beat < last)
  const land = landingOf(moving)
  const lands = land === null ? Infinity : seenAt(shot, land + lead.at)
  return {
    id: shot.id,
    from,
    beats: shot.beats,
    many: lead.clone.n,
    move: how,
    gesture: gestures[how],
    amount,
    every,
    accents: accents.length === 0 ? [0] : accents,
    landing: lands < last ? lands : null,
    sound,
    ease: shot.camera.ease,
    travel: travelOf(shot.camera.from, shot.camera.to),
    turns: shot.camera.to.az - shot.camera.from.az,
    worded: shot.word.place !== "none" && shot.word.text !== "",
  }
}

export const isFast = ({ ease, travel }: Pick<Moment, "ease" | "travel">): boolean =>
  ease === "whip" || ease === "snap" || travel > 1.2

const strongShare = 1 / 3

function strongCuts(shots: readonly Drafted[]): ReadonlySet<number> {
  const strength = (index: number) => {
    const [was, now] = [shots[index - 1]!, shots[index]!]
    const jump = Math.min(1.5, Math.abs(Math.log2(now.many) - Math.log2(was.many)) / 3)
    const waits = now.landing !== null && now.landing > 0
    return jump + (now.worded && !was.worded ? 1.6 : 0) + (isFast(now) ? 0.4 : 0) - (waits ? 0.6 : 0)
  }
  const ranked = shots
    .flatMap(({ cues }, index) => (index === 0 || cues !== undefined ? [] : [index]))
    .sort((a, b) => strength(b) - strength(a) || a - b)
  const picked = new Set<number>()
  for (const index of ranked) {
    if (picked.size >= Math.ceil(ranked.length * strongShare)) break
    if (!picked.has(index - 1) && !picked.has(index + 1)) picked.add(index)
  }
  return picked
}

export function heardOf(film: Film<FilmShot>): Heard {
  const { bpm, fps, score } = film
  let beat = 0
  const drafted = film.shots
    .filter(({ skipped }) => skipped !== true)
    .map((shot) => {
      const from = beat
      beat += shot.beats
      return momentOf(shot, from, score?.sounds[shot.id] ?? "none")
    })
  const strong = strongCuts(drafted)
  const [first, ...rest] = drafted.map(({ worded: _, ...moment }, index) => ({ ...moment, strong: strong.has(index) }))
  if (first === undefined) throw new Error("this film has no shots to hear")
  return {
    bpm,
    key: score?.key ?? 0,
    music: score?.music ?? (film.shots.every((shot) => shot.skipped === true || isFlat(shot)) ? "calm" : "none"),
    seconds: lengthOf(film) / fps,
    late: 0.5 / fps,
    end: beat,
    ...(score?.song === undefined || score.music === "none" ? {} : { song: score.song }),
    shots: [first, ...rest],
  }
}

export const secondsOf = ({ bpm }: Pick<Heard, "bpm">, beats: number): number => framesIn({ bpm, fps: 1 }, beats)
