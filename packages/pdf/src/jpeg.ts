import { jpegOrientation } from "@airdesign/doom"

export type Jpeg = {
  readonly width: number
  readonly height: number
  readonly components: 1 | 3 | 4
  readonly inverted: boolean
  readonly orientation: number
}

export const isJpeg = (bytes: Uint8Array): boolean => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff

export function readJpeg(bytes: Uint8Array): Jpeg | undefined {
  let at = 2
  let inverted = false
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return undefined
    const marker = bytes[at + 1]!
    if (marker === 0xff) {
      at += 1
      continue
    }
    const length = (bytes[at + 2]! << 8) | bytes[at + 3]!
    const body = at + 4
    if (marker === 0xee && String.fromCharCode(...bytes.subarray(body, body + 5)) === "Adobe") inverted = true
    const frame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (frame) {
      const components = bytes[body + 5]
      if (components !== 1 && components !== 3 && components !== 4) return undefined
      return {
        height: (bytes[body + 1]! << 8) | bytes[body + 2]!,
        width: (bytes[body + 3]! << 8) | bytes[body + 4]!,
        components,
        inverted: inverted && components === 4,
        orientation: jpegOrientation(bytes),
      }
    }
    at += 2 + length
  }
  return undefined
}
