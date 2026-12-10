import { limits } from "../model/index.js"
import { cleanSvg } from "./svg-clean.js"

export const mediaTypes = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"] as const

export type MediaType = (typeof mediaTypes)[number]

export type PixelSize = { readonly width: number; readonly height: number }

export type MediaRefusal = "type" | "size"

export type AcceptedMedia = PixelSize & {
  readonly bytes: Uint8Array
  readonly type: MediaType
  readonly alpha: boolean
}

const signatures: readonly (readonly [MediaType, readonly number[]])[] = [
  ["image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/gif", [0x47, 0x49, 0x46, 0x38]],
]

const frameMarkers: ReadonlySet<number> = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
])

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

const fourcc = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))

function isSvg(bytes: Uint8Array): boolean {
  const text = String.fromCharCode(...bytes.subarray(0, svgPrefix))
  const at = pastPrologue(text)
  return at >= 0 && text.startsWith("<svg", at) && tagEnd.test(text[at + 4] ?? "")
}

export function mediaTypeOf(bytes: Uint8Array): MediaType | null {
  for (const [type, signature] of signatures) {
    if (bytes.length >= signature.length && signature.every((byte, at) => bytes[at] === byte)) return type
  }
  if (bytes.length >= 16 && fourcc(bytes, 0) === "RIFF" && fourcc(bytes, 8) === "WEBP") return "image/webp"
  return isSvg(bytes) ? "image/svg+xml" : null
}

function jpegSize(bytes: Uint8Array, view: DataView): PixelSize | null {
  let at = 2
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return null
    const marker = bytes[at + 1] ?? 0
    const length = view.getUint16(at + 2)
    if (length < 2 || at + 2 + length > bytes.length) return null
    if (frameMarkers.has(marker) && length >= 7)
      return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) }
    at += 2 + length
  }
  return null
}

const uint24 = (bytes: Uint8Array, at: number) =>
  (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8) | ((bytes[at + 2] ?? 0) << 16)

function webpSize(bytes: Uint8Array, view: DataView): PixelSize | null {
  const chunk = fourcc(bytes, 12)
  if (bytes.length < (chunk === "VP8L" ? 25 : 30)) return null
  if (chunk === "VP8 ")
    return bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a
      ? { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff }
      : null
  if (chunk === "VP8L") {
    if (bytes[20] !== 0x2f) return null
    const bits = view.getUint32(21, true)
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
  }
  return chunk === "VP8X" ? { width: uint24(bytes, 24) + 1, height: uint24(bytes, 27) + 1 } : null
}

export function mediaSize(bytes: Uint8Array): PixelSize | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const type = mediaTypeOf(bytes)
  const svg = type === "image/svg+xml" ? cleanSvg(bytes) : undefined
  const size =
    svg !== undefined
      ? svg.ok
        ? svg.size
        : null
      : type === "image/png" && bytes.length >= 24
        ? { width: view.getUint32(16), height: view.getUint32(20) }
        : type === "image/gif" && bytes.length >= 10
          ? { width: view.getUint16(6, true), height: view.getUint16(8, true) }
          : type === "image/jpeg"
            ? jpegSize(bytes, view)
            : type === "image/webp"
              ? webpSize(bytes, view)
              : null
  return size !== null && size.width > 0 && size.height > 0 ? size : null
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

export function overPixelLimit(size: PixelSize): boolean {
  return size.width * size.height > limits.pixels
}

export type CleanedMedia = { readonly bytes: Uint8Array; readonly type: MediaType }

export function cleanedMedia(stored: Uint8Array): CleanedMedia | null {
  const type = mediaTypeOf(stored)
  if (type === null) return null
  if (type !== "image/svg+xml") return { bytes: stored, type }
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
