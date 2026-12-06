import type * as doom from "@airdesign/doom"

export type Pixels = { readonly width: number; readonly height: number; readonly rgba: Uint8Array }

type Filters = NonNullable<Extract<doom.ResolvedPaint, { kind: "image" }>["filters"]>

const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export const isPng = (bytes: Uint8Array): boolean => signature.every((byte, at) => bytes[at] === byte)

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const out = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream("deflate"))
  return new Uint8Array(await new Response(out).arrayBuffer())
}

const channelsOf: Readonly<Record<number, number>> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }

const passes = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
] as const

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

function unfilter(data: Uint8Array, at: number, rows: number, stride: number, step: number): Uint8Array {
  const out = new Uint8Array(rows * stride)
  for (let row = 0; row < rows; row += 1) {
    const kind = data[at + row * (stride + 1)]!
    const from = at + row * (stride + 1) + 1
    const line = row * stride
    for (let x = 0; x < stride; x += 1) {
      const left = x >= step ? out[line + x - step]! : 0
      const up = row > 0 ? out[line - stride + x]! : 0
      const corner = row > 0 && x >= step ? out[line - stride + x - step]! : 0
      const raw = data[from + x]!
      const guess =
        kind === 1 ? left : kind === 2 ? up : kind === 3 ? (left + up) >> 1 : kind === 4 ? paeth(left, up, corner) : 0
      out[line + x] = (raw + guess) & 0xff
    }
  }
  return out
}

export async function decodePng(bytes: Uint8Array): Promise<Pixels> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let at = 8
  let width = 0
  let height = 0
  let depth = 8
  let color = 6
  let interlaced = false
  let palette: Uint8Array = new Uint8Array()
  let transparency: Uint8Array = new Uint8Array()
  const idat: Uint8Array[] = []
  while (at + 8 <= bytes.length) {
    const length = view.getUint32(at)
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8))
    const body = bytes.subarray(at + 8, at + 8 + length)
    if (type === "IHDR") {
      width = view.getUint32(at + 8)
      height = view.getUint32(at + 12)
      depth = body[8]!
      color = body[9]!
      interlaced = body[12] === 1
    } else if (type === "PLTE") palette = body
    else if (type === "tRNS") transparency = body
    else if (type === "IDAT") idat.push(body)
    else if (type === "IEND") break
    at += 12 + length
  }
  const channels = channelsOf[color]
  if (channels === undefined || width === 0 || height === 0) throw new Error("not a PNG this writer reads")
  const joined = new Uint8Array(idat.reduce((sum, part) => sum + part.length, 0))
  idat.reduce((offset, part) => (joined.set(part, offset), offset + part.length), 0)
  const data = await inflate(joined)
  const rgba = new Uint8Array(width * height * 4)
  const bits = channels * depth
  const step = Math.max(1, bits >> 3)
  const max = (1 << Math.min(depth, 8)) - 1
  const keyed = color === 0 || color === 2 ? transparency : undefined
  const sample = (line: Uint8Array, x: number, channel: number): number => {
    if (depth === 16) return line[(x * channels + channel) * 2]!
    if (depth === 8) return line[x * channels + channel]!
    const bit = (x * channels + channel) * depth
    return (line[bit >> 3]! >> (8 - depth - (bit & 7))) & max
  }
  const raw16 = (line: Uint8Array, x: number, channel: number): number =>
    depth === 16
      ? (line[(x * channels + channel) * 2]! << 8) | line[(x * channels + channel) * 2 + 1]!
      : sample(line, x, channel)
  const put = (line: Uint8Array, x: number, target: number) => {
    const scale = (value: number) => (depth >= 8 ? value : Math.round((value * 255) / max))
    let r: number
    let g: number
    let b: number
    let a = 255
    if (color === 3) {
      const index = sample(line, x, 0)
      r = palette[index * 3] ?? 0
      g = palette[index * 3 + 1] ?? 0
      b = palette[index * 3 + 2] ?? 0
      a = transparency[index] ?? 255
    } else if (color === 0 || color === 4) {
      r = g = b = scale(sample(line, x, 0))
      if (color === 4) a = scale(sample(line, x, 1))
    } else {
      r = scale(sample(line, x, 0))
      g = scale(sample(line, x, 1))
      b = scale(sample(line, x, 2))
      if (color === 6) a = scale(sample(line, x, 3))
    }
    if (keyed !== undefined && keyed.length >= channels * 2) {
      const key = (channel: number) => (keyed[channel * 2]! << 8) | keyed[channel * 2 + 1]!
      const same = Array.from({ length: channels }, (_, channel) => raw16(line, x, channel) === key(channel))
      if (same.every(Boolean)) a = 0
    }
    rgba.set([r, g, b, a], target * 4)
  }
  let offset = 0
  for (const [x0, y0, dx, dy] of interlaced ? passes : ([[0, 0, 1, 1]] as const)) {
    const columns = Math.ceil((width - x0) / dx)
    const rows = Math.ceil((height - y0) / dy)
    if (columns <= 0 || rows <= 0) continue
    const stride = Math.ceil((columns * bits) / 8)
    const lines = unfilter(data, offset, rows, stride, step)
    offset += rows * (stride + 1)
    for (let row = 0; row < rows; row += 1) {
      const line = lines.subarray(row * stride, (row + 1) * stride)
      for (let x = 0; x < columns; x += 1) put(line, x, (y0 + row * dy) * width + x0 + x * dx)
    }
  }
  return { width, height, rgba }
}

const clamp = (value: number) => Math.max(0, Math.min(1, value))

export function filtered(pixels: Pixels, filters: Filters | undefined): Pixels {
  if (filters === undefined) return pixels
  const { exposure, contrast, saturation } = filters
  const rgba = new Uint8Array(pixels.rgba)
  const s = 1 + (saturation ?? 0)
  const mix = [
    [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s],
  ] as const
  for (let at = 0; at < rgba.length; at += 4) {
    let rgb = [rgba[at]! / 255, rgba[at + 1]! / 255, rgba[at + 2]! / 255]
    if (exposure !== undefined) rgb = rgb.map((value) => clamp(value * (1 + exposure)))
    if (contrast !== undefined) rgb = rgb.map((value) => clamp((value - 0.5) * (1 + contrast) + 0.5))
    if (saturation !== undefined) {
      const [r, g, b] = rgb as [number, number, number]
      rgb = mix.map(([kr, kg, kb]) => clamp(kr * r + kg * g + kb * b))
    }
    rgba[at] = Math.round(rgb[0]! * 255)
    rgba[at + 1] = Math.round(rgb[1]! * 255)
    rgba[at + 2] = Math.round(rgb[2]! * 255)
  }
  return { ...pixels, rgba }
}
