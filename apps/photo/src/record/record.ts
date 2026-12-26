import sharp from "sharp"

import type { Box } from "../photo-wire.ts"
import { clearedAt } from "./clear.ts"
import { type Film, openFilm, reelOf, type Shot, shotAt } from "./film.ts"
import { type Event, momentsIn, type Still } from "./moments.ts"

export type Screen = {
  readonly from: number
  readonly to: number
  readonly like: number | null
  readonly pointer: Box | null
  readonly picture: Uint8Array | null
}
export type Happened = Omit<Event, "pointer"> & { readonly pointer: { readonly x: number; readonly y: number } | null }
export type Recording = {
  readonly seconds: number
  readonly width: number
  readonly height: number
  readonly screens: readonly Screen[]
  readonly events: readonly Happened[]
}

const mostPictures = 24
const atOnce = 3
const largeFile = 8_000_000

async function several<Item, Made>(items: readonly Item[], make: (item: Item) => Promise<Made>): Promise<Made[]> {
  const made: Made[] = []
  let next = 0
  const work = async () => {
    while (next < items.length) {
      const at = next
      next += 1
      made[at] = await make(items[at]!)
    }
  }
  await Promise.all(Array.from({ length: atOnce }, work))
  return made
}

const pixelsOf = ({ rgb, width, height }: Shot) => sharp(rgb, { raw: { width, height, channels: 3 } })

async function fileOf(shot: Shot): Promise<Uint8Array> {
  const png = await pixelsOf(shot).png({ compressionLevel: 3 }).toBuffer()
  return png.length <= largeFile ? png : pixelsOf(shot).webp({ quality: 92, smartSubsample: true }).toBuffer()
}

const picturedIn = (stills: readonly Still[]): ReadonlySet<number> =>
  new Set(
    [...stills.keys()]
      .filter((at) => stills[at]!.like === null)
      .toSorted((a, b) => stills[b]!.to - stills[b]!.from - stills[a]!.to + stills[a]!.from)
      .slice(0, mostPictures),
  )

export async function recordingOf(file: string): Promise<Recording> {
  const film = await openFilm(file)
  const reel = await reelOf(film)
  const moments = momentsIn(reel)
  const { stills, events } = moments
  const by = film.width / reel.width
  const second = (frame: number) => Math.min(film.seconds, frame / reel.rate)
  const wider = ({ x, y, w, h }: Box): Box => ({
    x: Math.round(x * by),
    y: Math.round(y * by),
    w: Math.round(w * by),
    h: Math.round(h * by),
  })
  const pictured = picturedIn(stills)
  const screens = await several([...stills.keys()], async (at): Promise<Screen> => {
    const { from, to, like } = stills[at]!
    const own = { from: second(from), to: second(to), like }
    if (!pictured.has(at)) return { ...own, pointer: null, picture: null }
    const shots = new Map<number, Promise<Shot>>()
    const shot = (frame: number) => {
      const taken = shots.get(frame) ?? shotAt(film, second(frame))
      shots.set(frame, taken)
      return taken
    }
    const cleared = await clearedAt(reel, moments, at, shot)
    return { ...own, pointer: cleared.pointer, picture: await fileOf(cleared.shot) }
  })
  return {
    seconds: film.seconds,
    width: film.width,
    height: film.height,
    screens,
    events: events.map(({ from, to, did, box, by: down, pointer, pressed, waited }) => ({
      from: second(from),
      to: second(to),
      did,
      box: wider(box),
      by: Math.round(down * by),
      pointer: pointer === null ? null : { x: Math.round(pointer.x * by), y: Math.round(pointer.y * by) },
      pressed: pressed === null ? null : wider(pressed),
      waited: waited === null ? null : wider(waited),
    })),
  }
}

export async function shotsOf(file: string, seconds: readonly number[], widest: number): Promise<Uint8Array[]> {
  const film: Film = await openFilm(file)
  return several(seconds, async (second) =>
    pixelsOf(await shotAt(film, second, widest))
      .jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
      .toBuffer(),
  )
}
