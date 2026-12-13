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
  quick: 2,
  alpha: 3,
  bytesPerGroup: 3,
  charsPerGroup: 4,
})

const near = counts({
  tolerance: 2,
  busy: 3,
  reach: 2,
  red: 0.299,
  green: 0.587,
  blue: 0.114,
  level: 6,
  skipFullAbove: 1.85,
  resample: 1.2,
  gain: 0.75,
  step: 1.02,
  slack: 1.01,
  gentle: 1.35,
  quickGentle: 1.15,
  smooth: 1,
  firm: 2,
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

function filtered(pixels: Uint8ClampedArray, scan: Uint8Array, stride: number, y: number) {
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

const prefix = "data:image/png;base64,"

type Packed = { width: number; height: number; zip: Uint8Array }

function packed({ width, height, pixels }: Raster, level: 2 | 6 = png.quick): Packed {
  const stride = pixels.length / height
  const scan = new Uint8Array((stride + 1) * height)
  for (let y = 0; y < height; y++) filtered(pixels, scan, stride, y)
  return { width, height, zip: zlibSync(scan, { level }) }
}

const sizeOf = ({ zip }: Packed) =>
  prefix.length + png.charsPerGroup * Math.ceil((png.overhead + zip.length) / png.bytesPerGroup)

export const encoded = (raster: Raster, level: 2 | 6 = png.quick) => written(packed(raster, level))

function written({ width, height, zip }: Packed) {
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
  return prefix + btoa(text)
}

export function fitted(raster: Raster, limit: number, shrink: (raster: Raster, factor: number) => Raster) {
  const exact = packed(raster)
  if (sizeOf(exact) <= limit) return written(exact)
  const over = sizeOf(exact) / limit
  if (over <= near.gentle) {
    const smooth = nearLossless(raster, near.smooth)
    const quick = over <= near.quickGentle ? packed(smooth) : undefined
    if (quick && sizeOf(quick) <= limit) return written(quick)
    const gentle = packed(smooth, near.level)
    if (sizeOf(gentle) <= limit) return written(gentle)
  }
  let factor = over > near.skipFullAbove ? Math.sqrt(over * near.gain) : 1
  for (;;) {
    const asset = packed(nearLossless(factor > 1 ? shrink(raster, factor) : raster, near.firm), near.level)
    if (sizeOf(asset) <= limit) return written(asset)
    const penalty = factor > 1 ? 1 : near.resample
    factor *= Math.max(near.step, Math.sqrt((sizeOf(asset) / limit) * penalty) * near.slack)
  }
}

function blurred(from: Float32Array, along: number, across: number, step: number, jump: number) {
  const to = new Float32Array(from.length)
  const line = (b: number) => {
    for (let a = 0; a < along; a++) {
      const lo = Math.max(0, a - near.reach),
        hi = Math.min(along - 1, a + near.reach)
      let sum = 0
      for (let k = lo; k <= hi; k++) sum += from[b * jump + k * step]!
      to[b * jump + a * step] = sum / (hi - lo + 1)
    }
  }
  for (let b = 0; b < across; b++) line(b)
  return to
}

function busyness({ width, height, pixels }: Raster) {
  const luma = new Float32Array(width * height)
  for (let i = 0; i < luma.length; i++) {
    const at = i * png.word
    luma[i] = near.red * pixels[at]! + near.green * pixels[at + 1]! + near.blue * pixels[at + 2]!
  }
  const curve = new Float32Array(luma.length)
  const row = (y: number) => {
    for (let x = 0; x < width; x++) {
      const i = y * width + x,
        c = luma[i]!
      curve[i] =
        Math.abs(2 * c - (x ? luma[i - 1]! : c) - (x + 1 < width ? luma[i + 1]! : c)) +
        Math.abs(2 * c - (y ? luma[i - width]! : c) - (y + 1 < height ? luma[i + width]! : c))
    }
  }
  for (let y = 0; y < height; y++) row(y)
  return blurred(blurred(curve, width, height, 1, width), height, width, width, 1)
}

export function nearLossless(raster: Raster, floor = 0): Raster {
  const { width, height, pixels } = raster
  const out = new Uint8ClampedArray(pixels)
  const busy = floor < near.tolerance ? busyness(raster) : undefined
  const stride = pixels.length / height
  const row = (y: number) => {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * png.word
      if (pixels[i + png.alpha] !== png.mask) continue
      const allowed = busy
        ? Math.max(floor, Math.min(near.tolerance, Math.floor(busy[y * width + x]! / near.busy)))
        : floor
      if (allowed <= 0) continue
      const step = 2 * allowed + 1
      for (let c = 0; c < png.alpha; c++) {
        const guess = predict(
          x ? out[i - png.word + c]! : 0,
          y ? out[i - stride + c]! : 0,
          x && y ? out[i - stride - png.word + c]! : 0,
        )
        const v = pixels[i + c]!
        const r = guess + Math.round((v - guess) / step) * step
        out[i + c] = Math.abs(r - v) <= allowed && r >= 0 && r <= png.mask ? r : v
      }
    }
  }
  for (let y = 0; y < height; y++) row(y)
  return { width, height, pixels: out }
}
