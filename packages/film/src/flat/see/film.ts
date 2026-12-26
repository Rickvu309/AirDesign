import type { Hex } from "@airdesign/doom"
import type { Brush, Tools } from "../brush.js"
import type { Picture } from "../fills.js"
import type { Icon } from "../icons.js"
import { painterOf } from "../painter.js"
import type { Directed } from "../plan/plan.js"
import { facesIn, openTypeface } from "../typeface.js"
import { iconId, iconsIn, imagesIn } from "../wants.js"
import { beatsWorth, lastBeat, type Seen } from "./beats.js"
import { type Calm, calmOf, changedIn, greyOf, holdsThrough, isEmpty, isStill } from "./calm.js"
import { stagedOf } from "./staged.js"
import { type ToldShot, toldOf } from "./told.js"

type Source = {
  readonly tools: Tools
  readonly face: (family: string) => Promise<Uint8Array>
  readonly picture: (asset: string) => Promise<Picture | undefined>
  readonly icon: (name: string, tint: Hex | undefined) => Promise<Icon | undefined>
}

type Rest = { readonly shot: string; readonly beat: number; readonly seconds: number }
export type FilmTold = {
  readonly shots: readonly (ToldShot & { readonly holds?: boolean; readonly empty?: readonly [number, number] })[]
  readonly calm: Calm
  readonly rests: readonly Rest[]
  readonly ending: number
}

const look = { open: 0.06, samples: 8 } as const
const small = { width: 192, step: 0.25, frames: 160, next: 1 / 15, empty: 0.5 } as const

async function gathered<Value>(ids: ReadonlySet<string>, get: (id: string) => Promise<Value | undefined>) {
  const found = await Promise.all([...ids].map(async (id) => [id, await get(id)] as const))
  return new Map(found.flatMap(([id, value]) => (value === undefined ? [] : [[id, value] as const])))
}

export async function seenFilm(film: readonly (Directed | undefined)[], source: Source) {
  const staged = stagedOf(film)
  const drawn = staged.flatMap((each) =>
    each === undefined ? [] : [{ ...each.shot, layers: [...each.shot.layers, ...(each.kept.bodies?.values() ?? [])] }],
  )
  const every = (wants: (shot: (typeof drawn)[number]) => Iterable<string>) =>
    new Set(drawn.flatMap((shot) => [...wants(shot)]))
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
  const painters = staged.map((each) => each && painterOf(each.shot, source.tools, assets, each.kept))

  function draw(
    { shot, beat }: Seen,
    brush: Brush,
    size: { readonly width: number; readonly height: number },
    most = look.samples as number,
  ) {
    const last = (staged[shot]?.shot.beats ?? 0) - lastBeat
    const at = Math.min(beat, last)
    painters[shot]?.draw(brush, size, { open: at, close: at + (most === 1 ? 0 : look.open), most })
  }

  const { w, h } = staged.find((each) => each !== undefined)?.shot.size ?? { w: 16, h: 9 }
  const size = { width: small.width, height: Math.round((small.width * h) / w) }
  const brush = source.tools.sheet(size.width, size.height).getContext("2d")!
  const glance = (shot: number, beat: number) => {
    draw({ shot, beat }, brush, size, 1)
    return greyOf({ ...size, data: brush.getImageData(0, 0, size.width, size.height).data })
  }

  function told(bpm: number): FilmTold {
    const total = staged.reduce((sum, each) => sum + (each?.shot.beats ?? 0), 0)
    const step = Math.max(small.step, total / small.frames)
    const changes: number[] = []
    const rests: { shot: string; beat: number; seconds: number }[] = []
    let resting = false
    const measured = new Map<string, { holds?: boolean; empty?: readonly [number, number] }>()
    for (const [shot, each] of staged.entries()) {
      if (each === undefined) {
        resting = false
        continue
      }
      const { beats, id } = each.shot
      let [empty, bare]: [readonly [number, number] | undefined, number | undefined] = [undefined, undefined]
      const before = staged[shot - 1]
      const holds = before && holdsThrough(glance(shot - 1, before.shot.beats), glance(shot, 0))
      for (let beat = 0; beat < beats; beat += step) {
        const now = glance(shot, beat)
        const change = changedIn(now, glance(shot, beat + small.next))
        changes.push(change)
        if (isStill(change)) {
          if (!resting) rests.push({ shot: id, beat, seconds: 0 })
          rests.at(-1)!.seconds += (Math.min(step, beats - beat) * 60) / bpm
        }
        resting = isStill(change)
        bare = isEmpty(now) ? (bare ?? beat) : undefined
        if (bare !== undefined && beat - bare >= (empty === undefined ? small.empty : empty[1] - empty[0]))
          empty = [bare, beat]
      }
      measured.set(id, { ...(holds === undefined ? {} : { holds }), ...(empty === undefined ? {} : { empty }) })
    }
    return {
      shots: toldOf(staged, bpm).map((each) => ({ ...each, ...measured.get(each.id) })),
      calm: calmOf(changes),
      rests,
      ending: resting ? rests.at(-1)!.seconds : 0,
    }
  }

  function beats(most: number, shots: readonly number[]): readonly Seen[] {
    const worth = beatsWorth(
      staged.map((each, at) => (shots.includes(at) ? each : undefined)),
      most,
    )
    const kept: (Seen & { readonly grey: Uint8Array })[] = []
    for (const { shot, beat } of worth) {
      const [grey, last] = [glance(shot, beat), kept.at(-1)]
      if (last?.shot === shot && isStill(changedIn(last.grey, grey))) kept.splice(-1, 1, { ...last, until: beat })
      else kept.push({ shot, beat, grey })
    }
    return kept.map(({ grey: _, ...seen }) => seen)
  }

  return { draw, told, beats }
}
