import sharp from "sharp"

import { cutOut, type Matte } from "./cut-out.ts"
import { erase, type Fill, type Picture } from "./erase.ts"
import type { Runs } from "./models.ts"
import { placedIn } from "./place/place.ts"
import { readingOf } from "./place/read.ts"
import { longestSide, type PhotoAsk, type PhotoDone, type Refusal } from "./photo-wire.ts"

type Engines = { readonly matte: Matte; readonly fill: Fill; readonly read: Runs }

type Read = Picture & { readonly opacity: Uint8Array | undefined }

const longest = 4
const reading = (bytes: Uint8Array) => sharp(bytes, { ignoreIcc: true, limitInputPixels: longestSide ** 2, pages: 1 })

type Size = Pick<Picture, "width" | "height">

const encoded = async (pixels: Uint8Array, { width, height }: Size, channels: 3 | 4): Promise<Uint8Array> =>
  sharp(pixels, { raw: { width, height, channels } }).png({ compressionLevel: 3 }).toBuffer()
const png = async (...drawn: Parameters<typeof encoded>): Promise<PhotoDone> => ({ png: await encoded(...drawn) })

async function sizeOf(bytes: Uint8Array): Promise<{ width: number; height: number } | "size" | undefined> {
  try {
    const { width, height, format } = await sharp(bytes, { limitInputPixels: false }).metadata()
    if (format !== "jpeg" && format !== "png") return undefined
    return Math.max(width, height) > longestSide ? "size" : { width, height }
  } catch {
    return undefined
  }
}

async function read(bytes: Uint8Array): Promise<Read | Refusal> {
  const size = await sizeOf(bytes)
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

export async function photoWork(ask: PhotoAsk, { matte, fill, read: runs }: Engines): Promise<PhotoDone> {
  const picture = await read(ask.image)
  if (typeof picture === "string") return { refusal: picture }
  if (ask.op === "erase") {
    const mask = await readMask(ask.mask, picture)
    return mask === undefined ? { refusal: "mask" } : png(await erase(picture, mask, fill), picture, 3)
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
