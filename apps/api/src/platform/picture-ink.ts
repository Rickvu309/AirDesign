import { type AcceptedMedia, type Hex, acceptedMedia } from "@airdesign/doom"
import { brandColor } from "@airdesign/taste"

import { busy, cutRaster, drawSvg, spent } from "./svg-draw.js"

export class Busy extends Error {}

function done<Done>(answer: Done | undefined | typeof busy | typeof spent): Done {
  if (answer === busy || answer === spent) throw new Busy()
  if (answer === undefined) throw new Error("picture")
  return answer
}

async function cutPixels(taken: AcceptedMedia, lane: string): Promise<AcceptedMedia> {
  const cut = done(await cutRaster(lane, taken.bytes))
  if (cut.cut === undefined) return taken
  const again = acceptedMedia(cut.cut)
  return typeof again === "string" ? taken : again
}

export async function cutToInk(taken: AcceptedMedia, lane: string): Promise<AcceptedMedia> {
  return taken.alpha && taken.type !== "image/gif" ? cutPixels(taken, lane) : taken
}

const colorSide = 160

export async function inkColor(bytes: Uint8Array, lane: string): Promise<Hex | undefined> {
  const drawn = await drawSvg(lane, { bytes, density: 144, width: colorSide, height: colorSide, fit: "inside" })
  return drawn === undefined || drawn === busy || drawn === spent ? undefined : brandColor(drawn.rgba, 4)
}
