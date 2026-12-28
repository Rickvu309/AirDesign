import sharp from "sharp"

import { cutOut, type Matte } from "./cut-out.ts"
import { erase, type Fill, type Picture } from "./erase.ts"
import type { Runs } from "./models.ts"
import { placedIn } from "./place/place.ts"
import { readingOf } from "./place/read.ts"
import { type Box, longestSide, type PhotoAsk, type PhotoDone, type Refusal, type SplitLayer } from "./photo-wire.ts"
import { type SplitRuns, splitIn } from "./split/answer.ts"
import { linesOn } from "./split/reading.ts"
import { sheetsOf } from "./split/sheets.ts"

type Engines = {
  readonly matte: Matte
  readonly fill: Fill
  readonly read: Runs
  readonly words: () => Promise<SplitRuns>
}

type Read = Picture & { readonly opacity: Uint8Array | undefined }

const longest = 4
const largeSheet = 6_000_000
const webpSide = 16_383
const qualities = [92, 75, 50]
const reading = (bytes: Uint8Array) => sharp(bytes, { ignoreIcc: true, limitInputPixels: longestSide ** 2, pages: 1 })

type Size = Pick<Picture, "width" | "height">

const encoded = async (pixels: Uint8Array, { width, height }: Size, channels: 3 | 4): Promise<Uint8Array> =>
  sharp(pixels, { raw: { width, height, channels } }).png({ compressionLevel: 3 }).toBuffer()

async function sheetFile(pixels: Uint8Array, size: Size): Promise<Uint8Array> {
  let file = await encoded(pixels, size, 4)
  if (Math.max(size.width, size.height) > webpSide) return file
  for (const quality of qualities) {
    if (file.length < largeSheet) return file
    file = await sharp(pixels, { raw: { ...size, channels: 4 } })
      .webp({ quality, alphaQuality: 100, smartSubsample: true })
      .toBuffer()
  }
  return file
}

const png = async (...drawn: Parameters<typeof encoded>): Promise<PhotoDone> => ({ png: await encoded(...drawn) })

async function sizeOf(
  bytes: Uint8Array,
  whole = false,
): Promise<{ width: number; height: number } | "size" | undefined> {
  try {
    const { width, height, format } = await sharp(bytes, { limitInputPixels: false }).metadata()
    if (format !== "jpeg" && format !== "png" && format !== "webp") return undefined
    const large = whole ? width * height > longestSide ** 2 : Math.max(width, height) > longestSide
    return large ? "size" : { width, height }
  } catch {
    return undefined
  }
}

async function read(bytes: Uint8Array, whole: boolean): Promise<Read | Refusal> {
  const size = await sizeOf(bytes, whole)
  if (size === "size") return "size"
  if (size === undefined) return "picture"
  try {
    const { data, info } = await reading(bytes)
      .toColourspace("srgb")
      .ensureAlpha()
      .raw({ depth: "uchar" })
      .toBuffer({ resolveWithObject: true })
    const count = info.width * info.height
    const rgb = new Uint8Array(count * 3)
    const opacity = new Uint8Array(count)
    let clear = false
    for (let at = 0; at < count; at += 1) {
      rgb[at * 3] = data[at * 4]!
      rgb[at * 3 + 1] = data[at * 4 + 1]!
      rgb[at * 3 + 2] = data[at * 4 + 2]!
      opacity[at] = data[at * 4 + 3]!
      clear ||= opacity[at] !== 255
    }
    return { rgb, opacity: clear ? opacity : undefined, width: info.width, height: info.height }
  } catch {
    return "picture"
  }
}

async function readMask(bytes: Uint8Array, { width, height }: Picture): Promise<Uint8Array | undefined> {
  const size = await sizeOf(bytes)
  if (typeof size !== "object" || size.width !== width || size.height !== height) return undefined
  try {
    return await reading(bytes)
      .flatten({ background: "black" })
      .toColourspace("b-w")
      .extractChannel(0)
      .raw({ depth: "uchar" })
      .toBuffer()
  } catch {
    return undefined
  }
}

function shownOf(picture: Read, crop: Box | undefined): Read {
  if (crop === undefined) return picture
  const { rgb, opacity, width } = picture
  const [x, y] = [Math.round(crop.x * width), Math.round(crop.y * picture.height)]
  const [w, h] = [Math.round(crop.w * width), Math.round(crop.h * picture.height)].map((side) => Math.max(1, side))
  const size = { width: Math.min(w!, width - x), height: Math.min(h!, picture.height - y) }
  const part = (from: Uint8Array, each: number) => {
    const own = new Uint8Array(size.width * size.height * each)
    for (let row = 0; row < size.height; row += 1) {
      const start = ((y + row) * width + x) * each
      own.set(from.subarray(start, start + size.width * each), row * size.width * each)
    }
    return own
  }
  return { ...size, rgb: part(rgb, 3), opacity: opacity === undefined ? undefined : part(opacity, 1) }
}

export async function photoWork(ask: PhotoAsk, { matte, fill, read: runs, words }: Engines): Promise<PhotoDone> {
  const picture = await read(ask.image, ask.op === "split" || ask.op === "words")
  if (typeof picture === "string") return { refusal: picture }
  if (ask.op === "erase") {
    const mask = await readMask(ask.mask, picture)
    return mask === undefined ? { refusal: "mask" } : png(await erase(picture, mask, fill), picture, 3)
  }
  if (ask.op === "words") {
    const { width, height } = picture
    return { width, height, words: await linesOn(picture, (await words()).runs) }
  }
  if (ask.op === "split") {
    const { layers, ...size } = await splitIn(shownOf(picture, ask.crop), await words(), ask.words)
    const { sheets, of } = sheetsOf(layers)
    return {
      split: {
        ...size,
        sheets: await Promise.all(sheets.map(({ rgba, ...sheet }) => sheetFile(rgba, sheet))),
        layers: layers.map((layer): SplitLayer => {
          if (layer.kind !== "picture") return layer
          const { rgba: _rgba, piece: _piece, ...rest } = layer
          return { ...rest, ...of.get(layer)! }
        }),
      },
    }
  }
  if (ask.op === "place") {
    if (Math.max(picture.width, picture.height) > Math.min(picture.width, picture.height) * longest)
      return { placed: { works: false, why: "too-long", instead: null } }
    const placed = placedIn(await readingOf(picture, runs), picture.width, ask)
    if (!placed.works) return { placed }
    const { rgb, ...size } = placed.depth
    return { placed: { ...placed, depth: await encoded(rgb, size, 3) } }
  }
  const cut = await cutOut(picture, picture.opacity, ask.box, matte)
  return cut === undefined ? { refusal: "subject" } : png(cut, picture, 4)
}
