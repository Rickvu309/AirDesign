import * as doom from "@airdesign/doom"
import { directedOf, type FilmTold, seenFilm } from "@airdesign/film/flat"
import { createCanvas, loadImage, Path2D } from "@napi-rs/canvas"

import { numbersFont } from "./picture-view.js"
import type { FilmJob } from "./picture-wire.js"

type Source = Parameters<typeof seenFilm>[1]

const sheetLook = {
  one: 1_280,
  few: { most: 9, columns: 3, width: 640 },
  many: { most: 20, columns: 4, width: 480 },
  gap: 16,
  band: 36,
  numbers: 22,
  qualities: [85, 70, 55, 40],
} as const

const tools: Source["tools"] = {
  sheet: (width, height) => createCanvas(width, height) as never,
  path: (d) => new Path2D(d) as never,
}

export async function filmSheet(
  job: FilmJob,
  fold: doom.Doom,
  layers: ReadonlyMap<string, readonly doom.Resolved[]>,
  asset: (name: string) => Promise<Uint8Array | undefined>,
  own: Pick<Source, "face" | "icon">,
): Promise<{ readonly data: string; readonly film: FilmTold } | undefined> {
  const slides = doom.slidesOf(fold).map(({ id }) => id)
  const wanted = job.shots.map((id) => slides.indexOf(id as doom.NodeId))
  const film = await seenFilm(
    slides.map((id) => directedOf(fold, id, layers.get(id) ?? [])),
    {
      ...own,
      tools,
      picture: async (name) => {
        const bytes = await asset(name)
        if (bytes === undefined) return undefined
        const source = await loadImage(Buffer.from(bytes))
        return { source: source as never, width: source.width, height: source.height }
      },
    },
  )
  const look = wanted.length === 1 ? sheetLook.few : sheetLook.many
  const seen =
    job.beats === undefined
      ? film.beats(look.most, wanted)
      : wanted.flatMap((shot) => job.beats!.map((beat) => ({ shot, beat })))
  if (seen.length === 0) return undefined
  const { size } = doom.deckOf(fold)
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
    const until = "until" in moment ? ` to ${String(moment.until)}, still` : ""
    context.fillText(`Shot ${String(moment.shot + 1)}, beat ${String(moment.beat)}${until}`, x, y + band / 2)
    const tile = createCanvas(width, height)
    film.draw(moment, tile.getContext("2d") as never, { width, height })
    context.drawImage(tile, x, y + band)
  }
  const told = film.told(doom.propOf(doom.deckNode(fold), "film")?.bpm ?? 120)
  for (const quality of sheetLook.qualities) {
    const data = canvas.toBuffer("image/jpeg", quality).toString("base64")
    if (data.length <= job.bytes) return { data, film: told }
  }
  return undefined
}
