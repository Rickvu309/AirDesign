import { checkFlat } from "./flat/check.js"
import type { FlatShot } from "./flat/shot.js"

type Form = "solid" | "cuts" | "photo" | "print" | "world"
type Pattern =
  | "one"
  | "ring"
  | "rows"
  | "sun"
  | "wall"
  | "tunnel"
  | "word"
  | "swarm"
  | "rain"
  | "spiral"
  | "stack"
  | "sphere"
  | "line"
  | "table"
  | "avalanche"
export type Move =
  | "still"
  | "float"
  | "spin"
  | "flip"
  | "wave"
  | "double"
  | "burst"
  | "gather"
  | "drop"
  | "out"
  | "back"
  | "wake"
  | "roll"
  | "melt"
  | "chase"
  | "shake"
  | "open"
  | "assemble"
  | "beat"
  | "orbit"
  | "hop"
  | "turn"
export type Ease = "glide" | "push" | "whip" | "even" | "snap" | "spring"
export type Place = "none" | "behind" | "front" | "floor"

export type CameraFrame = {
  readonly az: number
  readonly el: number
  readonly far: number
  readonly mm: number
  readonly x: number
  readonly y: number
  readonly roll: number
}

export type Actor = {
  readonly cast: string
  readonly form: Form
  readonly clone: {
    readonly n: number
    readonly how: Pattern
    readonly gap: number
    readonly word: string
    readonly dress: number
  }
  readonly move: { readonly how: Move; readonly amount: number; readonly every: number }
  readonly size: number
  readonly turn: number
  readonly tilt: number
  readonly x: number
  readonly y: number
  readonly z?: number
  readonly at: number
}

export type Shot = {
  readonly id: string
  readonly beats: number
  readonly actors: readonly [Actor, ...Actor[]]
  readonly camera: { readonly from: CameraFrame; readonly to: CameraFrame; readonly ease: Ease }
  readonly ground: string
  readonly floor: boolean
  readonly word: {
    readonly text: string
    readonly place: Place
    readonly size: number
    readonly ink: string
    readonly x?: number
    readonly y?: number
    readonly arrive?: "letters" | "whole"
    readonly make?: "solid" | "painted"
    readonly line?: string
  }
  readonly freeze?: number
  readonly thaw?: number
  readonly light: {
    readonly az: number
    readonly el: number
    readonly hard: number
    readonly window?: number
    readonly sky?: number
    readonly sweep?: number
  }
  readonly set?: { readonly name: string; readonly props: Readonly<Record<string, number | boolean | string>> }
  readonly skipped?: boolean
}

export type FilmShot = Shot | FlatShot

export const isFlat = (shot: FilmShot): shot is FlatShot => "layers" in shot

export type Material = {
  readonly id: string
  readonly from: { readonly media: string } | { readonly shot: string; readonly beat: number }
  readonly made?: { readonly cut?: string; readonly empty?: string; readonly depth?: string }
  readonly frames?: { readonly from: number; readonly to: number }
  readonly face?: string
  readonly sides?: readonly { readonly cut: string; readonly turn: number }[]
  readonly thick: number
  readonly core?: string
  readonly colors: readonly string[]
}

export type Score = {
  readonly key: number
  readonly music: string
  readonly level?: { readonly music: number; readonly moves: number }
  readonly sounds: Readonly<Record<string, string>>
  readonly song?: Song
}

export type Song = { readonly media: string; readonly from?: number; readonly gain: number }

export type Film<Each extends FilmShot = Shot> = {
  readonly shape: "16:9" | "1:1" | "9:16"
  readonly bpm: number
  readonly fps: number
  readonly shots: readonly [Each, ...Each[]]
  readonly material: readonly Material[]
  readonly score?: Score
  readonly face?: string
}

export type Scene = Pick<Film, "bpm" | "fps" | "shape" | "material" | "face"> & { readonly shown: readonly FilmShot[] }

export function sceneOf({ bpm, fps, shape, material, shots, face }: Film<FilmShot>): Scene {
  const shown = new Set(material.flatMap(({ from }) => ("shot" in from ? [from.shot] : [])))
  const own = { bpm, fps, shape, material, ...(face === undefined ? {} : { face }) }
  return { ...own, shown: shots.filter(({ id }) => shown.has(id)) }
}

export type Cut = { readonly shot: FilmShot; readonly at: number; readonly frames: number; readonly drawn: number }

export const wordsIn = ({ actors, word }: Shot): string =>
  [
    ...(word.place === "none" ? [] : [word.text, word.line ?? ""]),
    ...actors.map(({ clone }) => (clone.how === "word" ? clone.word : "")),
  ]
    .join("\n")
    .trim()

export const speaks = (shot: Shot): boolean => wordsIn(shot) !== ""

type Tempo = Pick<Film, "bpm" | "fps">

export const framesIn = ({ bpm, fps }: Tempo, beats: number): number => (beats * 60 * fps) / bpm
export const beatsIn = ({ bpm, fps }: Tempo, frames: number): number => (frames * bpm) / 60 / fps

type Reel = Tempo & { readonly shots: readonly FilmShot[] }

const played = ({ shots }: Reel) => shots.filter(({ skipped }) => skipped !== true)

const alone = ({ same: _, sounds: __, bed: ____, join: ___, ...shot }: FlatShot): FlatShot => shot

const spare = ({ beats, same }: FlatShot, before: FilmShot | undefined): number => {
  if (same === undefined || before === undefined || !isFlat(before)) return beats / 2
  const ends = same.pairs.map((pair) => (pair.at ?? 0) + (pair.beats ?? same.beats))
  return beats - Math.max(same.beats, ...ends)
}

function joinInto(film: Reel, all: readonly FilmShot[], at: number): FlatShot["join"] {
  const [earlier, before, after] = [all[at - 2], all[at - 1], all[at]]
  if (before === undefined || after === undefined || !isFlat(before) || !isFlat(after)) return undefined
  if (after.join === undefined || after.same !== undefined) return undefined
  const beats = 2 * Math.min(after.join.beats / 2, spare(before, earlier), after.beats / 2)
  if (beats <= 0) return undefined
  const starts = all.slice(0, at - 1).reduce((sum, shot) => sum + shot.beats, 0)
  const [from, to] = [starts, starts + before.beats].map((beat) => Math.round(framesIn(film, beat)))
  return { ...after.join, beats, lasts: beatsIn(film, to! - from!) }
}

const flows = (shot: FilmShot): boolean => isFlat(shot) && shot.ground?.kind === "moving" && shot.ground.look === "flow"

function flowing(all: readonly FilmShot[], shot: FlatShot, at: number): FlatShot {
  if (shot.ground?.kind !== "moving" || !flows(shot)) return shot
  const run = all.slice(all.slice(0, Math.max(at, 0)).findLastIndex((each) => !flows(each)) + 1, Math.max(at, 0))
  return { ...shot, ground: { ...shot.ground, start: run.reduce((sum, { beats }) => sum + beats, 0) } }
}

export function asPlayed(film: Reel, bare: FilmShot): FilmShot {
  if (!isFlat(bare)) return bare
  const all = played(film)
  const at = all.findIndex(({ id }) => id === bare.id)
  const shot = flowing(all, bare, at)
  const [before, next] = at < 0 ? [] : [all[at - 1], all[at + 1]]
  const { join: asked, ...own } = shot
  const [join, joinNext] = at < 0 ? [] : [joinInto(film, all, at), joinInto(film, all, at + 1)]
  const comes = before !== undefined && isFlat(before) && (join !== undefined || shot.same !== undefined)
  if (!comes && joinNext === undefined) return asked === undefined ? shot : own
  return {
    ...own,
    ...(comes ? { before: flowing(all, alone(before), at - 1) } : {}),
    ...(join === undefined ? {} : { join }),
    ...(joinNext === undefined ? {} : { next: { ...flowing(all, alone(next as FlatShot), at + 1), join: joinNext } }),
  }
}

export function cutsOf(film: Film<FilmShot>): Cut[] {
  let beat = 0
  return played(film).map((own) => {
    const shot = asPlayed(film, own)
    const at = Math.round(framesIn(film, beat))
    beat += shot.beats
    const frames = Math.round(framesIn(film, beat)) - at
    return { shot, at, frames, drawn: Math.max(frames, Math.ceil(framesIn(film, shot.beats) - 1e-6)) }
  })
}

export const lengthOf = (film: Film<FilmShot>): number =>
  Math.round(
    framesIn(
      film,
      played(film).reduce((sum, { beats }) => sum + beats, 0),
    ),
  )

const mostClones = 20_000
const mostMinutes = 60
const mostTempo = 400
const mostRate = 120

export function checkShot(shot: FilmShot) {
  const { id, beats } = shot
  if (!(beats > 0)) throw new Error(`shot ${id} has no length`)
  if (isFlat(shot)) {
    checkFlat(shot)
    return
  }
  for (const { clone } of shot.actors)
    if (!(clone.n >= 1 && clone.n <= mostClones)) throw new Error(`shot ${id} asks for ${String(clone.n)} clones`)
}

function checkNoCircle({ material, shots }: Film<FilmShot>) {
  const clear = new Set<string>()
  const above = new Set<string>()
  const visit = (id: string) => {
    if (above.has(id)) throw new Error(`shot ${id} shows itself`)
    const shot = shots.find((each) => each.id === id)
    if (shot === undefined || isFlat(shot) || clear.has(id)) return
    above.add(id)
    for (const { cast } of shot.actors) {
      const from = material.find((each) => each.id === cast)?.from
      if (from !== undefined && "shot" in from) visit(from.shot)
    }
    above.delete(id)
    clear.add(id)
  }
  for (const { id } of shots) visit(id)
}

export function checkFilm(film: Film<FilmShot>) {
  const { bpm, fps, shots } = film
  if (!(bpm >= 1 && bpm <= mostTempo && fps >= 1 && fps <= mostRate)) throw new Error("this film has no usable tempo")
  shots.forEach(checkShot)
  checkNoCircle(film)
  const frames = lengthOf(film)
  if (!(frames >= 1 && frames <= mostMinutes * 60 * fps)) throw new Error("this film is empty or over an hour")
}

type Stops = Pick<Shot, "beats" | "freeze" | "thaw">

export function heldAt({ beats, freeze = beats, thaw = Infinity }: Stops, beat: number): number {
  return beat < freeze ? beat : beat < thaw ? freeze : freeze + beat - thaw
}

export function seenAt({ beats, freeze = beats, thaw = Infinity }: Stops, held: number): number {
  return held <= freeze ? held : held - freeze + thaw
}

export const actedBeats = ({ beats, freeze = beats, thaw }: Stops): number =>
  thaw === undefined ? beats : beats - Math.max(0, thaw - freeze)

const ratios = { "16:9": [16, 9], "1:1": [1, 1], "9:16": [9, 16] } as const

export const ratioOf = (shape: Film["shape"]): number => ratios[shape][0] / ratios[shape][1]

export function sizeOf(shape: Film["shape"], short: number): readonly [number, number] {
  const [across, down] = ratios[shape]
  const unit = short / Math.min(across, down)
  return [Math.round((across * unit) / 8) * 8, Math.round((down * unit) / 2) * 2]
}
