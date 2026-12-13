import { zlibSync } from "fflate"

const table = Uint32Array.from({ length: 256 }, (_, i) => {
  let v = i
  for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1
  return v
})

export type Raster = { width: number; height: number; pixels: Uint8ClampedArray }

export function encoded({ width, height, pixels }: Raster) {
  const stride = width * 4
  const scan = new Uint8Array((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    let to = y * (stride + 1)
    scan[to++] = 1
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x
      scan[to++] = pixels[i]! - (x < 4 ? 0 : pixels[i - 4]!)
    }
  }
  const zip = zlibSync(scan, { level: 2 })
  const out = new Uint8Array(57 + zip.length)
  const view = new DataView(out.buffer)
  out.set([137, 80, 78, 71, 13, 10, 26, 10])
  let at = 8
  function chunk(tag: string, bytes: Uint8Array) {
    view.setUint32(at, bytes.length)
    at += 4
    const start = at
    for (const c of tag) out[at++] = c.charCodeAt(0)
    out.set(bytes, at)
    at += bytes.length
    let crc = -1
    for (let i = start; i < at; i++) crc = table[(crc ^ out[i]!) & 255]! ^ (crc >>> 8)
    view.setUint32(at, ~crc)
    at += 4
  }
  const header = new Uint8Array(13)
  const size = new DataView(header.buffer)
  size.setUint32(0, width)
  size.setUint32(4, height)
  header.set([8, 6], 8)
  chunk("IHDR", header)
  chunk("IDAT", zip)
  chunk("IEND", new Uint8Array())
  let text = ""
  for (let i = 0; i < out.length; i += 8192) text += String.fromCharCode(...out.subarray(i, i + 8192))
  return "data:image/png;base64," + btoa(text)
}
