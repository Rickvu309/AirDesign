import {
  type AcceptedMedia,
  type Hex,
  acceptedMedia,
  inkBox,
  inkDrawSize,
  mediaTypeOf,
  svgToInk,
} from "@airdesign/doom"
import { brandColor } from "@airdesign/taste"
import type { Sharp } from "sharp"

import { drawSvg } from "./svg-draw.js"

const decoder = async () => (await import("sharp")).default

const whole = (ink: ReturnType<typeof inkBox>, width: number, height: number) =>
  ink === null || (ink.w === width && ink.h === height)

async function alphaOf(drawn: Sharp) {
  const { data, info } = await drawn.ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true })
  return { ink: inkBox(data, info.width, info.height, 1), width: info.width, height: info.height }
}

async function cutVector(taken: AcceptedMedia): Promise<AcceptedMedia> {
  const size = inkDrawSize(taken)
  const ask = { bytes: taken.bytes, density: (72 * size.width) / taken.width, ...size, fit: "fill" } as const
  const painted = await drawSvg(ask)
  if (painted === undefined) throw new Error("svg")
  const drawn = { ink: inkBox(painted.rgba, painted.width, painted.height, 4), ...painted }
  if (drawn.ink === null || whole(drawn.ink, drawn.width, drawn.height)) return taken
  const again = acceptedMedia(svgToInk(taken.bytes, drawn.ink, drawn))
  return typeof again === "string" ? taken : again
}

async function cutRaster(taken: AcceptedMedia): Promise<AcceptedMedia> {
  const sharp = await decoder()
  const drawn = await alphaOf(sharp(taken.bytes))
  if (drawn.ink === null || whole(drawn.ink, drawn.width, drawn.height)) return taken
  const { x: left, y: top, w: width, h: height } = drawn.ink
  const again = acceptedMedia(
    new Uint8Array(await sharp(taken.bytes).extract({ left, top, width, height }).png().toBuffer()),
  )
  return typeof again === "string" ? taken : again
}

export async function cutToInk(taken: AcceptedMedia): Promise<AcceptedMedia> {
  if (taken.type === "image/svg+xml") return cutVector(taken)
  return taken.alpha && taken.type !== "image/gif" ? cutRaster(taken) : taken
}

const colorSide = 160

export async function inkColor(bytes: Uint8Array): Promise<Hex | undefined> {
  if (mediaTypeOf(bytes) === "image/svg+xml") {
    const drawn = await drawSvg({ bytes, density: 144, width: colorSide, height: colorSide, fit: "inside" })
    return drawn === undefined ? undefined : brandColor(drawn.rgba, 4)
  }
  const sharp = await decoder()
  const { data } = await sharp(bytes, { density: 144 })
    .resize(colorSide, colorSide, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return brandColor(data, 4)
}
