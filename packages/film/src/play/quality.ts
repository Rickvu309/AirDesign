import { type Film, sizeOf } from "../film.js"
import type { Quality } from "../keep/pieces.js"

const codecs = ["avc1.640033", "avc1.4d0033", "vp09.00.51.08", "av01.0.13M.08"]
const smallest = 8
const bitsPerPixel = 0.35

export async function qualityFor(
  { shape, fps }: Pick<Film, "shape" | "fps">,
  short: number,
  passes: number,
): Promise<Quality> {
  if (!(short >= smallest)) throw new Error(`no such size: ${short}`)
  const [width, height] = sizeOf(shape, short)
  if (typeof VideoEncoder === "undefined") throw new Error("this browser cannot make video")
  for (const codec of codecs) {
    const bitrate = Math.round(width * height * fps * bitsPerPixel)
    const { supported } = await VideoEncoder.isConfigSupported({ codec, width, height, bitrate, framerate: fps })
    if (supported === true) return { width, height, passes, codec, bitsPerPixel }
  }
  throw new Error("this browser cannot make video at this size")
}
