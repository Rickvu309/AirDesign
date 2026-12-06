export type Jpeg = {
  readonly width: number
  readonly height: number
  readonly components: 1 | 3 | 4
  readonly inverted: boolean
  readonly orientation: number
}

export const isJpeg = (bytes: Uint8Array): boolean => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff

function exifOrientation(bytes: Uint8Array, start: number, end: number): number {
  if (String.fromCharCode(...bytes.subarray(start, start + 4)) !== "Exif") return 1
  const tiff = start + 6
  const little = bytes[tiff] === 0x49
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (at: number) => view.getUint16(at, little)
  const ifd = tiff + view.getUint32(tiff + 4, little)
  if (ifd + 2 > end) return 1
  for (let entry = 0; entry < u16(ifd); entry += 1) {
    const at = ifd + 2 + entry * 12
    if (at + 12 > end) break
    if (u16(at) === 0x0112) return u16(at + 8)
  }
  return 1
}

export function readJpeg(bytes: Uint8Array): Jpeg | undefined {
  let at = 2
  let inverted = false
  let orientation = 1
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return undefined
    const marker = bytes[at + 1]!
    if (marker === 0xff) {
      at += 1
      continue
    }
    const length = (bytes[at + 2]! << 8) | bytes[at + 3]!
    const body = at + 4
    if (marker === 0xe1) orientation = exifOrientation(bytes, body, at + 2 + length)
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
        orientation: orientation >= 1 && orientation <= 8 ? orientation : 1,
      }
    }
    at += 2 + length
  }
  return undefined
}
