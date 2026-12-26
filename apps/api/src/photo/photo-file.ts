import type { PhotoMark } from "@airdesign/catalog"
import { limits, mediaTypeOf } from "@airdesign/doom"
import sharp from "sharp"

import type { Pixels } from "./photo-pixels.js"

const longestSide = 4_096
const seeThroughSide = 2_560
const leastSide = 640

export class NotAPhoto extends Error {}

const bytesOf = (data: Buffer) => new Uint8Array(data.buffer, data.byteOffset, data.length)

async function opened(bytes: Uint8Array, whole = false) {
  const type = mediaTypeOf(bytes)
  if (type === undefined || type === null || type === "image/svg+xml") throw new NotAPhoto()
  const picture = sharp(bytes, { limitInputPixels: limits.pixels })
  const about = await picture.metadata()
  if ((about.pages ?? 1) > 1) throw new NotAPhoto()
  const fits = whole && about.width * about.height <= longestSide ** 2
  const turned = picture.autoOrient()
  const sized = fits ? turned : turned.resize(longestSide, longestSide, { fit: "inside", withoutEnlargement: true })
  return { seeThrough: about.hasAlpha, upright: sized.toColourspace("srgb") }
}

export async function pixelsOf(bytes: Uint8Array): Promise<Pixels & { readonly seeThrough: boolean }> {
  const { upright, seeThrough } = await opened(bytes)
  const { data, info } = await upright.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data: bytesOf(data), width: info.width, height: info.height, seeThrough }
}

export async function uprightJpeg(bytes: Uint8Array, whole = false) {
  const { upright } = await opened(bytes, whole)
  const { data, info } = await upright
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
    .toBuffer({ resolveWithObject: true })
  return { bytes: bytesOf(data), width: info.width, height: info.height }
}

export async function maskOf(marks: readonly PhotoMark[], width: number, height: number): Promise<Uint8Array> {
  const long = Math.max(width, height)
  const drawn = marks.map((mark) => {
    if ("box" in mark) {
      const { x, y, w, h } = mark.box
      return `<rect x="${String(x * width)}" y="${String(y * height)}" width="${String(w * width)}" height="${String(h * height)}" fill="white"/>`
    }
    const [first] = mark.points
    const points = mark.points.length === 1 ? [first!, first!] : mark.points
    const line = points.map(([x, y]) => `${String(x * width)},${String(y * height)}`).join(" ")
    return `<polyline points="${line}" fill="none" stroke="white" stroke-width="${String(mark.width * long)}" stroke-linecap="round" stroke-linejoin="round"/>`
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}"><rect width="100%" height="100%" fill="black"/>${drawn.join("")}</svg>`
  const png = await sharp(Buffer.from(svg), { limitInputPixels: limits.pixels })
    .resize(width, height, { fit: "fill" })
    .greyscale()
    .threshold(1)
    .png()
    .toBuffer()
  return bytesOf(png)
}

export async function pictureFile({ data, width, height }: Pixels, seeThrough: boolean) {
  const raw = sharp(data, { raw: { width, height, channels: 4 } })
  for (
    let side = Math.min(Math.max(width, height), seeThrough ? seeThroughSide : longestSide);
    side >= leastSide || side === Math.max(width, height);
    side = Math.floor(side * 0.8)
  ) {
    const sized = raw.clone().resize(side, side, { fit: "inside", withoutEnlargement: true })
    const made = seeThrough
      ? sized.png({ compressionLevel: 9, adaptiveFiltering: true })
      : sized.removeAlpha().jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
    const { data: file, info } = await made.toBuffer({ resolveWithObject: true })
    if (file.length < limits.media) return { bytes: bytesOf(file), width: info.width, height: info.height }
  }
  return undefined
}

export async function seeThroughFile({ data, width, height }: Pixels): Promise<Uint8Array> {
  const png = await sharp(data, { raw: { width, height, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toBuffer()
  return bytesOf(png)
}
