import * as doom from "@airdesign/doom"
import { directedOf, seenFilm } from "@airdesign/film/flat"
import { createCanvas, loadImage, Path2D } from "@napi-rs/canvas"

import { numbersFont } from "./picture-view.js"
import type { FilmJob, FilmMade } from "./picture-wire.js"

type Source = Parameters<typeof seenFilm>[1]

const sheetLook = {
  one: 1_280,
  few: { most: 9, columns: 3, width: 640 },
  many: { most: 20, columns: 4, width: 480 },
  sides: { one: 1_600, many: 1_000 },
  shots: 10,
  sheets: 3,
  before: 2,
  gap: 16,
  band: 36,
  numbers: 22,
  qualities: [85, 70, 55, 40],
} as const

const tools: Source["tools"] = {
  sheet: (width, height) => createCanvas(width, height) as never,
  path: (d) => new Path2D(d) as never,
}

export function reelOf(fold: doom.Doom, shots: readonly string[]) {
  const reel = doom.slidesOf(fold).flatMap((slide) => {
    const { id } = slide
    return doom.propOf(slide, "skipped") !== true || shots.includes(id) ? [id] : []
  })
  const near = reel.filter(
    (id, at) =>
      doom.propOf(fold.nodes.get(id), "timing") !== undefined &&
      shots.some((shot) => {
        const from = at - reel.indexOf(shot as doom.NodeId)
        return from >= -sheetLook.before && from <= 1
      }),
  )
  return { reel, near }
}

function smaller(image: Awaited<ReturnType<typeof loadImage>>, side: number) {
  const { width, height } = image
  const scale = Math.min(1, side / Math.max(width, height))
  if (scale === 1) return { source: image as never, width, height }
  const sheet = createCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)))
  sheet.getContext("2d").drawImage(image, 0, 0, sheet.width, sheet.height)
  return { source: sheet as never, width: sheet.width, height: sheet.height }
}

const chunksOf = <Each>(all: readonly Each[], most: number): readonly (readonly Each[])[] => {
  const count = Math.ceil(all.length / most)
  const size = Math.ceil(all.length / Math.max(1, count))
  return Array.from({ length: count }, (_, at) => all.slice(at * size, (at + 1) * size))
}

type Laying = {
  readonly film: Awaited<ReturnType<typeof seenFilm>>
  readonly size: { readonly w: number; readonly h: number }
  readonly look: { readonly columns: number; readonly width: number }
  readonly bytes: number
  readonly numbers: readonly number[]
}
type Moments = ReturnType<Laying["film"]["beats"]>

function laid(seen: Moments, { film, size, look, bytes, numbers }: Laying): string | undefined {
  const { gap, band } = sheetLook
  const columns = Math.min(look.columns, seen.length)
  const width = seen.length === 1 ? sheetLook.one : look.width
  const height = Math.round((width * size.h) / size.w)
  const canvas = createCanvas(
    gap + columns * (width + gap),
    gap + Math.ceil(seen.length / columns) * (band + height + gap),
  )
  const context = canvas.getContext("2d")
  context.fillStyle = "gainsboro"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.font = numbersFont(sheetLook.numbers)
  context.textBaseline = "middle"
  context.fillStyle = "dimgray"
  for (const [at, moment] of seen.entries()) {
    const x = gap + (at % columns) * (width + gap)
    const y = gap + Math.floor(at / columns) * (band + height + gap)
    const until = moment.until === undefined ? "" : ` to ${String(moment.until)}, still`
    context.fillText(`Shot ${String(numbers[moment.shot])}, beat ${String(moment.beat)}${until}`, x, y + band / 2)
    const tile = createCanvas(width, height)
    film.draw(moment, tile.getContext("2d") as never, { width, height })
    context.drawImage(tile, x, y + band)
  }
  return sheetLook.qualities
    .map((quality) => () => canvas.toBuffer("image/jpeg", quality).toString("base64"))
    .reduce<string | undefined>((found, encode) => {
      if (found !== undefined) return found
      const data = encode()
      return data.length <= bytes ? data : undefined
    }, undefined)
}

export async function filmSheets(
  job: FilmJob,
  fold: doom.Doom,
  {
    reel,
    layers,
  }: Pick<ReturnType<typeof reelOf>, "reel"> & {
    readonly layers: ReadonlyMap<doom.NodeId, readonly doom.Resolved[]>
  },
  asset: (name: string) => Promise<Uint8Array | undefined>,
  own: Pick<Source, "face" | "icon">,
  now: () => number = Date.now,
): Promise<FilmMade | undefined> {
  const shots = job.shots.map((id) => reel.indexOf(id as doom.NodeId))
  let gone = 0
  const side = shots.length === 1 ? sheetLook.sides.one : sheetLook.sides.many
  const load = async (name: string) => {
    try {
      const bytes = await asset(name)
      if (bytes !== undefined) return smaller(await loadImage(Buffer.from(bytes)), side)
    } catch {}
    gone += 1
    return undefined
  }
  let last: Promise<unknown> = Promise.resolve()
  const picture = (name: string) => {
    const next = last.then(async () => load(name))
    last = next
    return next
  }
  const film = await seenFilm(
    reel.map((id) => {
      const own = layers.get(id)
      return own && directedOf(fold, id, own)
    }),
    { ...own, tools, picture, now },
    { bpm: doom.propOf(doom.deckNode(fold), "film")?.bpm ?? 120, shots },
  )
  const look = shots.length === 1 ? sheetLook.few : sheetLook.many
  const groups = chunksOf(shots, sheetLook.shots)
  const { size } = doom.deckOf(fold)
  const all = doom.slidesOf(fold).map(({ id }) => id)
  const numbers = reel.map((id) => all.indexOf(id) + 1)
  const sheets = groups.slice(0, sheetLook.sheets).flatMap((group) => {
    const seen =
      job.beats === undefined
        ? film.beats(look.most, group)
        : group.flatMap((shot) => job.beats!.map((beat) => ({ shot, beat })))
    const data = seen.length === 0 ? undefined : laid(seen, { film, size, look, bytes: job.bytes, numbers })
    return data === undefined ? [] : [{ data, shots: group.map((shot) => reel[shot]!) }]
  })
  if (sheets.length === 0) return undefined
  const told = film.told()
  const { until } = told.flashes
  const left = groups.slice(sheetLook.sheets).flat()
  return {
    sheets,
    film: told,
    missing: gone > 0,
    notes: [
      ...(gone === 0
        ? []
        : [
            `${gone === 1 ? "1 picture" : `${String(gone)} pictures`} of the film could not be loaded, so the shots are drawn without. Ask again in a moment.`,
          ]),
      ...(until === undefined
        ? []
        : [
            `The film is heavy, so flashing was checked only up to beat ${String(Math.floor(until.beat))} of ${doom.propOf(fold.nodes.get(until.shot as doom.NodeId), "name") ?? until.shot}.`,
          ]),
      ...(left.length === 0
        ? []
        : [`Shots from ${reel[left[0]!]!} on are measured but not pictured. Ask for each with target.`]),
    ],
  }
}
