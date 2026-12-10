import { limits } from "../model/index.js"
import { type PixelSize, fourcc, overPixelLimit, rasterSize, rasterType } from "./raster-size.js"
import { cleanSvg } from "./svg-clean.js"

export { type PixelSize, overPixelLimit }

export const mediaTypes = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"] as const

export type MediaType = (typeof mediaTypes)[number]

export type MediaRefusal = "type" | "size"

export type AcceptedMedia = PixelSize & {
  readonly bytes: Uint8Array
  readonly type: MediaType
  readonly alpha: boolean
}

const svgPrefix = 1024

const space = /\s/
const spaces = /\s*/y
const tagEnd = /[\s>/]/

function pastSpace(text: string, at: number): number {
  spaces.lastIndex = at
  spaces.test(text)
  return spaces.lastIndex
}

function pastComments(text: string, at: number): number {
  for (at = pastSpace(text, at); text.startsWith("<!--", at); at = pastSpace(text, at)) {
    const end = text.indexOf("-->", at + 4)
    if (end < 0) return -1
    at = end + 3
  }
  return at
}

function pastPrologue(text: string): number {
  let at = pastSpace(text, text.startsWith("\u00ef\u00bb\u00bf") ? 3 : 0)
  if (text.startsWith("<?xml", at) && space.test(text[at + 5] ?? "")) {
    const end = text.indexOf(">", at + 6)
    if (end < at + 7 || text[end - 1] !== "?") return -1
    at = end + 1
  }
  at = pastComments(text, at)
  if (at < 0 || !text.startsWith("<!DOCTYPE", at) || !space.test(text[at + 9] ?? "")) return at
  const end = text.indexOf(">", at + 10)
  return end < 0 || text.slice(at, end).includes("[") ? -1 : pastComments(text, end + 1)
}

function isSvg(bytes: Uint8Array): boolean {
  const text = String.fromCharCode(...bytes.subarray(0, svgPrefix))
  const at = pastPrologue(text)
  return at >= 0 && text.startsWith("<svg", at) && tagEnd.test(text[at + 4] ?? "")
}

export function mediaTypeOf(bytes: Uint8Array): MediaType | null {
  return rasterType(bytes) ?? (isSvg(bytes) ? "image/svg+xml" : null)
}

export function mediaSize(bytes: Uint8Array): PixelSize | null {
  if (mediaTypeOf(bytes) !== "image/svg+xml") return rasterSize(bytes)
  const svg = cleanSvg(bytes)
  return svg.ok ? svg.size : null
}

function pngAlpha(bytes: Uint8Array, view: DataView): boolean {
  if (bytes[25] === 4 || bytes[25] === 6) return true
  let at = 8
  while (at + 8 <= bytes.length) {
    const kind = fourcc(bytes, at + 4)
    if (kind === "tRNS") return true
    if (kind === "IDAT" || kind === "IEND") return false
    at += 12 + view.getUint32(at)
  }
  return false
}

function gifAlpha(bytes: Uint8Array): boolean {
  const table = (bytes[10] ?? 0) & 0x80 ? 3 * 2 ** (((bytes[10] ?? 0) & 0x07) + 1) : 0
  let at = 13 + table
  while (at + 1 < bytes.length && bytes[at] === 0x21) {
    if (bytes[at + 1] === 0xf9) return ((bytes[at + 3] ?? 0) & 0x01) === 1
    at += 2
    while (at < bytes.length && bytes[at] !== 0) at += (bytes[at] ?? 0) + 1
    at += 1
  }
  return false
}

export function mediaAlpha(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const type = mediaTypeOf(bytes)
  if (type === "image/png") return pngAlpha(bytes, view)
  if (type === "image/gif") return gifAlpha(bytes)
  if (type === "image/svg+xml") return true
  if (type !== "image/webp" || bytes.length < 25) return false
  const chunk = fourcc(bytes, 12)
  if (chunk === "VP8X") return ((bytes[20] ?? 0) & 0x10) !== 0
  return chunk === "VP8L" && ((view.getUint32(21, true) >>> 28) & 1) === 1
}

export type CleanedMedia = { readonly bytes: Uint8Array; readonly type: MediaType }

export function cleanedMedia(stored: Uint8Array): CleanedMedia | null {
  const type = mediaTypeOf(stored)
  if (type === null) return null
  if (type !== "image/svg+xml") {
    const size = rasterSize(stored)
    return size === null || overPixelLimit(size) ? null : { bytes: stored, type }
  }
  const svg = cleanSvg(stored)
  return svg.ok ? { bytes: svg.bytes, type } : null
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
