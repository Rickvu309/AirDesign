import type { Hex } from "@airdesign/doom"
import type { Brush, Tools } from "../brush.js"
import type { Picture } from "../fills.js"
import type { Icon } from "../icons.js"
import { painterOf } from "../painter.js"
import { type Directed, textOf } from "../plan/plan.js"
import { pathsIn } from "../plan/stand.js"
import { drawnIn, playerOf } from "../played.js"
import type { FlatShot } from "../shot.js"
import { facesIn, openTypeface } from "../typeface.js"
import { iconId, iconsIn, imagesIn, type Lost, lostSigns } from "../wants.js"
import { beatsWorth, lastBeat, type Seen } from "./beats.js"
import { barely, type Calm, type Glance, calmOf, changedIn, holdsThrough, isEmpty, isStill } from "./calm.js"
import { type Flashes, flashesIn } from "./flash.js"
import { type Staged, stagedOf } from "./staged.js"
import { type ToldShot, toldOf } from "./told.js"

type Source = {
  readonly now: () => number
  readonly tools: Tools
  readonly face: (family: string) => Promise<Uint8Array>
  readonly picture: (asset: string) => Promise<Picture | undefined>
  readonly icon: (name: string, tint: Hex | undefined) => Promise<Icon | undefined>
}

type Rest = { readonly shot: string; readonly beat: number; readonly seconds: number }
export type FilmTold = {
  readonly shots: readonly (ToldShot & {
    readonly holds?: boolean
    readonly empty?: readonly [number, number]
    readonly lost: readonly Lost[]
  })[]
  readonly calm: Calm
  readonly rests: readonly Rest[]
  readonly ending?: number
  readonly flashes: Flashes
}
type Wanted = { readonly bpm: number; readonly shots: readonly number[] }

const look = { open: 0.06, samples: 8 } as const
const small = { width: 192, step: 0.25, frames: 160, least: 24, layers: 60_000, next: 1 / 15, empty: 0.5 } as const

const flashing = { fps: 30, width: 96, samples: 8, ms: 2_500 } as const

async function gathered<Value>(ids: ReadonlySet<string>, get: (id: string) => Promise<Value | undefined>) {
  const found = await Promise.all([...ids].map(async (id) => [id, await get(id)] as const))
  return new Map(found.flatMap(([id, value]) => (value === undefined ? [] : [[id, value] as const])))
}

const blurs = 4

function weightOf({ layers, motion }: FlatShot): number {
  const paths = pathsIn(layers)
  let weight = paths.size
  for (const [id, tracks] of Object.entries(motion))
    for (const { by, keys } of tracks)
      if (by === "letter" || by === "word") {
        const node = paths.get(id)?.at(-1)
        weight +=
          (node === undefined ? 0 : textOf(node).length) * (keys.some(({ blur }) => blur !== undefined) ? blurs : 1)
      }
  return weight
}

const onPlain = (shot: Directed | undefined) =>
  shot?.timing.ground === undefined
    ? shot
    : { ...shot, timing: { ...shot.timing, ground: { ...shot.timing.ground, look: "plain" as const } } }

export async function seenFilm(film: readonly (Directed | undefined)[], source: Source, { bpm, shots: asked }: Wanted) {
  const staged = stagedOf(film, bpm)
  const shots = [...new Set(asked)].filter((at) => staged[at] !== undefined).toSorted((one, other) => one - other)
  const carriesNothing = ({ played: { own }, before }: Staged) =>
    before !== undefined && own.same === undefined && own.join === undefined
  const ends = shots.flatMap((at) => (carriesNothing(staged[at]!) ? [staged[at]!.before!.plan.shot] : []))
  const drawn = [...shots.flatMap((at) => drawnIn(staged[at]!.played)), ...ends]
  const every = (wants: (shot: FlatShot) => Iterable<string>) => new Set(drawn.flatMap((shot) => [...wants(shot)]))
  const [files, pictures, icons] = await Promise.all([
    gathered(
      every(({ layers }) => facesIn(layers).keys()),
      source.face,
    ),
    gathered(every(imagesIn), source.picture),
    gathered(every(iconsIn), async (id) => {
      const at = id.lastIndexOf(" ")
      return source.icon(id.slice(0, at), (id.slice(at + 1) || undefined) as Hex | undefined)
    }),
  ])
  const typeface = await openTypeface(files)
  const assets = {
    typeface,
    pictures: (asset: string) => pictures.get(asset),
    icons: (name: string, tint: string | undefined) => icons.get(iconId(name, tint)),
  }
  const players = new Map(shots.map((at) => [at, playerOf(staged[at]!.played, source.tools, assets)]))

  function draw(
    { shot, beat }: Seen,
    brush: Brush,
    size: { readonly width: number; readonly height: number },
    most = look.samples as number,
  ) {
    const last = (staged[shot]?.plan.shot.beats ?? 0) - lastBeat
    const at = Math.min(beat, last)
    players.get(shot)?.draw(brush, size, { open: at, close: at + (most === 1 ? 0 : look.open), most })
  }

  const lively = film.some((each) => (each?.timing.ground?.look ?? "plain") !== "plain")
  const calmed = lively ? stagedOf(film.map(onPlain), bpm) : staged
  const plainly = lively
    ? new Map(shots.map((at) => [at, playerOf(calmed[at]!.played, source.tools, assets)]))
    : players

  const { w, h } = staged.find((each) => each !== undefined)?.plan.shot.size ?? { w: 16, h: 9 }
  const size = { width: small.width, height: Math.round((small.width * h) / w) }
  const brush = source.tools.sheet(size.width, size.height).getContext("2d")!
  const taken = () => brush.getImageData(0, 0, size.width, size.height).data
  const glance = (shot: number, beat: number) => {
    draw({ shot, beat }, brush, size, 1)
    return taken()
  }
  const layersAt = (shot: number, beat: number, whole: Glance) => {
    if (!lively) return whole
    plainly.get(shot)?.draw(brush, size, { open: beat, close: beat, most: 1 })
    return taken()
  }
  const endOf = (shot: FlatShot) => {
    const at = shot.beats - lastBeat
    painterOf(shot, source.tools, assets).draw(brush, size, { open: at, close: at, most: 1 })
    return taken()
  }

  const stirring = shots.reduce(
    (sum, at) => sum + staged[at]!.stirs.reduce((all, { start, end }) => all + end - start, 0),
    0,
  )
  const fullest = Math.max(1, ...drawn.map(weightOf))
  const frames = Math.min(small.frames, Math.max(small.least, small.layers / fullest))
  const step = Math.max(small.step, stirring / frames)

  function flashes(): Flashes {
    const every = staged.flatMap((each, shot) => {
      if (each === undefined) return []
      const { stirs, turns, plan } = each
      return [{ shot, id: plan.shot.id, beats: plan.shot.beats, stirs, turns }]
    })
    if (every.length > shots.length) return { found: [] }
    const size = { width: flashing.width, height: Math.round((flashing.width * h) / w) }
    const brush = source.tools.sheet(size.width, size.height).getContext("2d")!
    const [{ fps }, begins] = [flashing, source.now()]
    const late = (share: number) => source.now() - begins > share * flashing.ms
    const lookAt = (shot: number, beat: number, fine: boolean) => {
      draw({ shot, beat }, brush, size, fine ? flashing.samples : 1)
      return brush.getImageData(0, 0, size.width, size.height).data
    }
    return flashesIn(every, lookAt, size, { bpm, fps, late })
  }

  function stretchesIn({ stirs, plan }: Staged) {
    const all: { readonly start: number; readonly end: number; readonly stirs: boolean }[] = []
    let last = 0
    for (const { start, end } of stirs) {
      if (start > last) all.push({ start: last, end: start, stirs: false })
      const pieces = Math.ceil((end - start) / step)
      const long = (end - start) / pieces
      for (let at = 0; at < pieces; at += 1)
        all.push({ start: start + at * long, end: start + (at + 1) * long, stirs: true })
      last = end
    }
    const { beats } = plan.shot
    if (beats > last) all.push({ start: last, end: beats, stirs: false })
    return all
  }

  function told(): FilmTold {
    const changes: { readonly change: number; readonly beats: number }[] = []
    const rests: { shot: string; beat: number; seconds: number }[] = []
    const stills = new Map<string, { start: number; end: number }[]>()
    const measured = new Map<string, { holds?: boolean; empty?: readonly [number, number]; lost: readonly Lost[] }>()
    let [resting, last]: [boolean, { at: number; seen: Glance } | undefined] = [false, undefined]
    for (const shot of shots) {
      const each = staged[shot]!
      const { id, beats } = each.plan.shot
      const first = glance(shot, 0)
      if (last?.at !== shot - 1 || !isStill(changedIn(last.seen, first))) resting = false
      const holds = carriesNothing(each)
        ? holdsThrough(endOf(calmed[shot]!.before!.plan.shot), layersAt(shot, 0, first))
        : undefined
      const calm: { start: number; end: number }[] = []
      stills.set(id, calm)
      let [empty, bare]: [readonly [number, number] | undefined, number | undefined] = [undefined, undefined]
      for (const { start, end, stirs } of stretchesIn(each)) {
        const long = end - start
        const middle = (start + end) / 2
        const tells = each.tells.some((one) => middle > one.start && middle < one.end)
        const now = glance(shot, middle)
        const seen = stirs ? changedIn(now, glance(shot, Math.min(end, middle + small.next))) : 0
        const change = tells ? Math.max(seen, barely) : seen
        changes.push({ change, beats: long })
        const still = isStill(change)
        if (still) {
          if (!resting) rests.push({ shot: id, beat: start, seconds: 0 })
          rests.at(-1)!.seconds += (long * 60) / bpm
          if (calm.at(-1)?.end === start) calm.at(-1)!.end = end
          else calm.push({ start, end })
        }
        resting = still
        bare = !tells && isEmpty(layersAt(shot, middle, now)) ? (bare ?? start) : undefined
        if (bare !== undefined && end - bare >= (empty === undefined ? small.empty : empty[1] - empty[0]))
          empty = [bare, end]
      }
      last = { at: shot, seen: glance(shot, beats) }
      const lost = lostSigns(each.plan.shot, typeface)
      measured.set(id, { lost, ...(holds === undefined ? {} : { holds }), ...(empty === undefined ? {} : { empty }) })
    }
    const ends = last?.at === film.length - 1
    return {
      shots: toldOf(staged, bpm, shots, stills).map((each) => ({ ...each, ...measured.get(each.id)! })),
      calm: calmOf(changes),
      rests,
      flashes: flashes(),
      ...(ends ? { ending: resting ? rests.at(-1)!.seconds : 0 } : {}),
    }
  }

  function beats(most: number, wanted: readonly number[]): readonly Seen[] {
    const worth = beatsWorth(
      staged.map((each, at) => (wanted.includes(at) ? each : undefined)),
      most,
    )
    const kept: (Seen & { readonly glance: Glance })[] = []
    for (const { shot, beat } of worth) {
      const [now, last] = [glance(shot, beat), kept.at(-1)]
      const from = last?.until ?? last?.beat ?? 0
      const { stirs, plan } = staged[shot]!
      const stirred =
        stirs.some(({ start, end }) => start < beat && end > from) ||
        plan.presses.some(({ at }) => at > from && at <= beat)
      if (last?.shot === shot && !stirred && isStill(changedIn(last.glance, now)))
        kept.splice(-1, 1, { ...last, until: beat })
      else kept.push({ shot, beat, glance: now })
    }
    return kept.map(({ glance: _, ...seen }) => seen)
  }

  return { draw, told, beats }
}
