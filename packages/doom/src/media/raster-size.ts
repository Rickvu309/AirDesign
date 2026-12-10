import { limits } from "../model/index.js"

export type PixelSize = { readonly width: number; readonly height: number }

export type RasterType = "image/png" | "image/jpeg" | "image/gif" | "image/webp"

const signatures: readonly (readonly [RasterType, readonly number[]])[] = [
  ["image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/gif", [0x47, 0x49, 0x46, 0x38]],
]

const frameMarkers: ReadonlySet<number> = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
])

export const fourcc = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))

export function rasterType(bytes: Uint8Array): RasterType | null {
  for (const [type, signature] of signatures) {
    if (bytes.length >= signature.length && signature.every((byte, at) => bytes[at] === byte)) return type
  }
  return bytes.length >= 16 && fourcc(bytes, 0) === "RIFF" && fourcc(bytes, 8) === "WEBP" ? "image/webp" : null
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

function gifSize(bytes: Uint8Array, view: DataView): PixelSize | null {
  if (bytes.length < 13) return null
  let width = view.getUint16(6, true)
  let height = view.getUint16(8, true)
  const table = (flags: number) => ((flags & 0x80) === 0 ? 0 : 3 << ((flags & 7) + 1))
  const skipBlocks = (from: number) => {
    let at = from
    while (at < bytes.length && bytes[at] !== 0) at += (bytes[at] ?? 0) + 1
    return at + 1
  }
  let at = 13 + table(bytes[10] ?? 0)
  while (at < bytes.length) {
    const kind = bytes[at]
    if (kind === 0x21) at = skipBlocks(at + 2)
    else if (kind === 0x2c && at + 10 <= bytes.length) {
      width = Math.max(width, view.getUint16(at + 1, true) + view.getUint16(at + 5, true))
      height = Math.max(height, view.getUint16(at + 3, true) + view.getUint16(at + 7, true))
      at = skipBlocks(at + 11 + table(bytes[at + 9] ?? 0))
    } else break
  }
  return { width, height }
}

export function rasterSize(bytes: Uint8Array): PixelSize | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const type = rasterType(bytes)
  const size =
    type === "image/png" && bytes.length >= 24
      ? { width: view.getUint32(16), height: view.getUint32(20) }
      : type === "image/gif"
        ? gifSize(bytes, view)
        : type === "image/jpeg"
          ? jpegSize(bytes, view)
          : type === "image/webp"
            ? webpSize(bytes, view)
            : null
  return size !== null && size.width > 0 && size.height > 0 ? size : null
}

export function overPixelLimit(size: PixelSize): boolean {
  return size.width * size.height > limits.pixels
}
