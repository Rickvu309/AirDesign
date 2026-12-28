import { type AcceptedMedia, type Hex, acceptedMedia } from "@airdesign/doom"
import { brandColor } from "@airdesign/taste"

import { busy, cutRaster, drawSvg, spent } from "./svg-draw.js"

type Uncut = "busy" | "stopped" | "type" | "size"

async function cutPixels(taken: AcceptedMedia, lane: string): Promise<AcceptedMedia | Uncut> {
  const cut = await cutRaster(lane, taken.bytes)
  if (cut === busy || cut === spent) return "busy"
  if (cut === undefined) return "stopped"
  if ("refusal" in cut) return cut.refusal
  if (cut.cut === undefined) return taken
  const again = acceptedMedia(cut.cut)
  return typeof again === "string" ? taken : again
}

export async function cutToInk(taken: AcceptedMedia, lane: string): Promise<AcceptedMedia | Uncut> {
  return taken.alpha && taken.type !== "image/gif" ? cutPixels(taken, lane) : taken
}

const colorSide = 160

export async function inkColor(bytes: Uint8Array, lane: string): Promise<Hex | undefined> {
  const drawn = await drawSvg(lane, { bytes, density: 144, width: colorSide, height: colorSide, fit: "inside" })
  return drawn === undefined || drawn === busy || drawn === spent ? undefined : brandColor(drawn.rgba, 4)
}
