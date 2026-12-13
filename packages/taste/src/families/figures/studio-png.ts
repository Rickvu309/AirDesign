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
  paeth: 4,
  batch: 8192,
})

const table = Uint32Array.from({ length: png.alphabet }, (_, i) => {
  let v = i
  for (let k = 0; k < png.bits; k++) v = v & 1 ? png.polynomial ^ (v >>> 1) : v >>> 1
  return v
})

export type Raster = { width: number; height: number; pixels: Uint8ClampedArray }

function predict(left: number, above: number, corner: number) {
  const dl = Math.abs(above - corner),
    da = Math.abs(left - corner)
  const dc = Math.abs(left + above - 2 * corner)
  return dl <= da && dl <= dc ? left : da <= dc ? above : corner
}

export function encoded({ width, height, pixels }: Raster) {
  const stride = pixels.length / height
  const scan = new Uint8Array((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    let to = y * (stride + 1)
    scan[to++] = png.paeth
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x
      const left = x >= png.word ? pixels[i - png.word]! : 0
      const above = y ? pixels[i - stride]! : 0
      const corner = y && x >= png.word ? pixels[i - stride - png.word]! : 0
      scan[to++] = pixels[i]! - predict(left, above, corner)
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
