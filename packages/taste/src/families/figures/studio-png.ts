import { counts } from "../../tree/index.js"
import { zlibSync } from "fflate"

const png = counts({
  alphabet: 256,
  bits: 8,
  polynomial: 0xedb88320,
  word: 4,
  overhead: 57,
  start: 137,
  headerBytes: 13,
  mask: 255,
  rgba: 6,
  batch: 8192,
})

const table = Uint32Array.from({ length: png.alphabet }, (_, i) => {
  let v = i
  for (let k = 0; k < png.bits; k++) v = v & 1 ? png.polynomial ^ (v >>> 1) : v >>> 1
  return v
})

export type Raster = { width: number; height: number; pixels: Uint8ClampedArray }

export function encoded({ width, height, pixels }: Raster) {
  const stride = pixels.length / height
  const scan = new Uint8Array((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    let to = y * (stride + 1)
    scan[to++] = 1
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x
      scan[to++] = pixels[i]! - (x < png.word ? 0 : pixels[i - png.word]!)
    }
  }
  const zip = zlibSync(scan, { level: 2 })
  const out = new Uint8Array(png.overhead + zip.length)
  const view = new DataView(out.buffer)
  out.set([png.start, ...new TextEncoder().encode("PNG\r\n\x1a\n")])
  let at = png.bits
  function chunk(tag: string, bytes: Uint8Array) {
    view.setUint32(at, bytes.length)
    at += png.word
    const start = at
    for (const c of tag) out[at++] = c.charCodeAt(0)
    out.set(bytes, at)
    at += bytes.length
    let crc = -1
    for (let i = start; i < at; i++) crc = table[(crc ^ out[i]!) & png.mask]! ^ (crc >>> png.bits)
    view.setUint32(at, ~crc)
    at += png.word
  }
  const header = new Uint8Array(png.headerBytes)
  const size = new DataView(header.buffer)
  size.setUint32(0, width)
  size.setUint32(png.word, height)
  header.set([png.bits, png.rgba], png.bits)
  chunk("IHDR", header)
  chunk("IDAT", zip)
  chunk("IEND", new Uint8Array())
  let text = ""
  for (let i = 0; i < out.length; i += png.batch) text += String.fromCharCode(...out.subarray(i, i + png.batch))
  return "data:image/png;base64," + btoa(text)
}
