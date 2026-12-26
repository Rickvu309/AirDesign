import { zipSync } from "fflate"
import sharp from "sharp"

import type { Decoded } from "./picture-decode.js"

const headerBytes = 33
const srgb = Buffer.from("000000017352474200aece1ce9", "hex")
const sampled = { rows: 4, every: 64 } as const
const flat = { compressionLevel: 3, adaptiveFiltering: false } as const
const filtered = { compressionLevel: 5, adaptiveFiltering: true } as const
const flatPixelsPerByte = 16

const packed = ({ width, height, rgba }: Decoded, options: typeof flat | typeof filtered) =>
  sharp(rgba, { raw: { width, height, channels: 4 } })
    .removeAlpha()
    .png(options)
    .toBuffer()

function sampleOf({ width, height, rgba }: Decoded): Decoded {
  const row = width * 4
  const bands = Array.from({ length: Math.ceil(height / sampled.every) }, (_, band) => {
    const top = band * sampled.every
    return rgba.subarray(top * row, Math.min(height, top + sampled.rows) * row)
  })
  const joined = Buffer.concat(bands)
  return { width, height: joined.length / row, rgba: joined }
}

export async function opaquePng(pixels: Decoded): Promise<Uint8Array> {
  const sample = sampleOf(pixels)
  const { length } = await packed(sample, flat)
  const plain = length * flatPixelsPerByte < sample.width * sample.height
  const png = await packed(pixels, plain ? flat : filtered)
  return Buffer.concat([png.subarray(0, headerBytes), srgb, png.subarray(png.indexOf("IDAT") - 4)])
}

const endBytes = 22

export function zipParts() {
  const directory: Uint8Array[] = []
  let written = 0
  return {
    file(name: string, bytes: Uint8Array): Uint8Array {
      const zip = zipSync({ [name]: [bytes, { level: 0 }] })
      const end = zip.length - endBytes
      const from = new DataView(zip.buffer, zip.byteOffset + end).getUint32(16, true)
      const entry = zip.slice(from, end)
      new DataView(entry.buffer).setUint32(42, written, true)
      directory.push(entry)
      written += from
      return zip.subarray(0, from)
    },
    end(): Uint8Array {
      const last = new DataView(new ArrayBuffer(endBytes))
      last.setUint32(0, 0x06054b50, true)
      for (const at of [8, 10]) last.setUint16(at, directory.length, true)
      last.setUint32(12, Buffer.concat(directory).length, true)
      last.setUint32(16, written, true)
      return Buffer.concat([...directory, new Uint8Array(last.buffer)])
    },
  }
}
