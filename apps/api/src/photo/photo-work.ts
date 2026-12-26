import sharp from "sharp"

import type { Finished, FinishAsk, PhotoAsk, Shaded, ShadowAsk, Upright, UprightAsk } from "./photo-asks.js"
import { maskOf, NotAPhoto, pictureFile, pixelsOf, seeThroughFile, uprightJpeg } from "./photo-file.js"
import { gradesOf } from "./photo-light.js"
import { type Pixels, throughTable } from "./photo-pixels.js"
import type { Plane } from "./photo-plane.js"
import { cutByFrame, shadowPicture, shadowUnder, workSide } from "./photo-shadow.js"
import { straightened } from "./photo-straighten.js"
import { tableOf, tablePoints } from "./photo-tone.js"

async function upright({ bytes, marks, whole }: UprightAsk): Promise<Upright> {
  const made = await uprightJpeg(bytes, whole)
  return { bytes: made.bytes, ...(marks === undefined ? {} : { mask: await maskOf(marks, made.width, made.height) }) }
}

type Opened = Awaited<ReturnType<typeof pixelsOf>>

async function shaped(source: Opened, shape: Uint8Array | undefined): Promise<Opened> {
  const known = shape === undefined ? undefined : await pixelsOf(shape)
  if (known?.seeThrough !== true || known.data.length !== source.data.length) return source
  for (let at = 3; at < known.data.length; at += 4) source.data[at] = known.data[at]!
  return { ...source, seeThrough: true }
}

const clear = ({ data }: Pixels) => {
  for (let at = 0; at < data.length; at += 4) if (data[at + 3] === 0) data.fill(0, at, at + 3)
}

const solid = ({ data }: Pixels) => {
  for (let at = 3; at < data.length; at += 4) if (data[at] !== 255) return false
  return true
}

async function finish({ source, cut, shape, like, recipe }: FinishAsk): Promise<Finished> {
  const judged = await shaped(await pixelsOf(source), shape)
  const wanted = like === undefined ? undefined : await pixelsOf(like)
  const grades = gradesOf(recipe, judged, wanted)
  const { straighten } = recipe
  if (cut === undefined && shape === undefined && straighten === undefined && grades.length === 0) return "same"
  const base = cut === undefined ? judged : await pixelsOf(cut)
  const seeThrough = base.seeThrough && !solid(base)
  const level = straighten === undefined ? base : await straightened(base, straighten, seeThrough)
  const graded = grades.length === 0 ? level : throughTable(level, tableOf(grades), tablePoints)
  if (seeThrough) clear(graded)
  const file = await pictureFile(graded, seeThrough)
  return file === undefined ? { refusal: "size" } : { ...file, alpha: seeThrough }
}

function solidBox({ data, width, height }: Pixels) {
  const rows = new Uint32Array(height)
  const columns = new Uint32Array(width)
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      if (data[(y * width + x) * 4 + 3]! > 127) {
        rows[y]! += 1
        columns[x]! += 1
      }
  const [top, left] = [rows, columns].map((counts) => counts.findIndex((count) => count > 2)) as [number, number]
  if (top < 0 || left < 0) return undefined
  const [bottom, right] = [rows, columns].map((counts) => counts.findLastIndex((count) => count > 2)) as [
    number,
    number,
  ]
  return { left, top, width: right - left + 1, height: bottom - top + 1 }
}

const alphaOf = ({ data, width, height }: Pixels): Plane => ({
  data: Float32Array.from({ length: width * height }, (_, at) => data[at * 4 + 3]! / 255),
  width,
  height,
})

function inkOf({ data, width, height }: Pixels) {
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let at = 3; at < data.length; at += 4) {
    if (data[at]! < 1) continue
    const x = ((at - 3) / 4) % width
    const y = Math.floor((at - 3) / 4 / width)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  return { left, top, width: right - left + 1, height: bottom - top + 1 }
}

const raw = ({ data, width, height }: Pixels) => sharp(data, { raw: { width, height, channels: 4 } })

async function piece(picture: Pixels, box: ReturnType<typeof inkOf>): Promise<Pixels> {
  const data = await raw(picture).extract(box).raw().toBuffer()
  return { data: new Uint8Array(data), width: box.width, height: box.height }
}

async function shadow({ bytes, side, strength, ground }: ShadowAsk): Promise<Shaded> {
  const picture = await pixelsOf(bytes)
  const box = solidBox(picture)
  if (solid(picture) || box === undefined) return { refusal: "solid" }
  if (cutByFrame(alphaOf(picture))) return { refusal: "cut" }
  const scale = workSide / Math.max(box.width, box.height)
  const size = {
    width: Math.max(1, Math.round(box.width * scale)),
    height: Math.max(1, Math.round(box.height * scale)),
  }
  const alpha = await raw(await piece(picture, box))
    .extractChannel(3)
    .resize(size.width, size.height, { fit: "fill" })
    .raw()
    .toBuffer()
  const cast = shadowUnder({ ...size, data: Float32Array.from(alpha, (value) => value / 255) }, side)
  const drawn = shadowPicture(cast, [ground[0], ground[1], ground[2]], strength)
  const ink = inkOf(drawn)
  return {
    bytes: await seeThroughFile(await piece(drawn, ink)),
    place: {
      x: (box.left + (ink.left - cast.padX) / scale) / picture.width,
      y: (box.top + (ink.top - cast.padY) / scale) / picture.height,
      w: ink.width / scale / picture.width,
      h: ink.height / scale / picture.height,
    },
  }
}

const refusing =
  <Ask, Answer>(run: (ask: Ask) => Promise<Answer>) =>
  (ask: Ask) =>
    run(ask).catch((error: unknown) => {
      if (error instanceof NotAPhoto) return { refusal: "picture" as const }
      throw error
    })

const jobs = { upright: refusing(upright), finish: refusing(finish), shadow: refusing(shadow) } as const

export const photoWork = (ask: PhotoAsk): Promise<unknown> =>
  (jobs[ask.kind] as (ask: PhotoAsk) => Promise<unknown>)(ask)
