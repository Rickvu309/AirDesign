import { limits } from "../model/index.js"
import { type MediaType, mediaAlpha, mediaTypeOf } from "./media-bytes.js"
import { type PixelSize, overPixelLimit, rasterSize } from "./raster-size.js"
import { cleanSvg } from "./svg-clean.js"

type MediaRefusal = "type" | "size"

export type AcceptedMedia = PixelSize & {
  readonly bytes: Uint8Array
  readonly type: MediaType
  readonly alpha: boolean
}

export function mediaSize(bytes: Uint8Array): PixelSize | null {
  if (mediaTypeOf(bytes) !== "image/svg+xml") return rasterSize(bytes)
  const svg = cleanSvg(bytes)
  return svg.ok ? svg.size : null
}

export function acceptedMedia(raw: Uint8Array): AcceptedMedia | MediaRefusal {
  const type = mediaTypeOf(raw)
  if (type === null) return "type"
  if (raw.byteLength >= limits.media) return "size"
  const svg = type === "image/svg+xml" ? cleanSvg(raw) : undefined
  if (svg?.ok === false) return svg.refusal
  const bytes = svg?.bytes ?? raw
  const size = svg?.size ?? mediaSize(bytes)
  if (size === null) return "type"
  if (overPixelLimit(size)) return "size"
  return { bytes, type, width: size.width, height: size.height, alpha: mediaAlpha(bytes) }
}
