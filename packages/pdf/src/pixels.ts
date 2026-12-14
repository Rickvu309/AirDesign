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
  const first = Math.min(step, stride)
  for (let row = 0; row < rows; row += 1) {
    const kind = data[at + row * (stride + 1)]!
    const from = at + row * (stride + 1) + 1
    const line = row * stride
    if (kind === 1) {
      for (let x = 0; x < first; x += 1) out[line + x] = data[from + x]! & 0xff
      for (let x = step; x < stride; x += 1) out[line + x] = (data[from + x]! + out[line + x - step]!) & 0xff
    } else if (kind === 2) {
      if (row === 0) {
        for (let x = 0; x < stride; x += 1) out[line + x] = data[from + x]! & 0xff
      } else {
        const prev = line - stride
        for (let x = 0; x < stride; x += 1) out[line + x] = (data[from + x]! + out[prev + x]!) & 0xff
      }
    } else if (kind === 3) {
      if (row === 0) {
        for (let x = 0; x < first; x += 1) out[line + x] = data[from + x]! & 0xff
        for (let x = step; x < stride; x += 1) out[line + x] = (data[from + x]! + (out[line + x - step]! >> 1)) & 0xff
      } else {
        const prev = line - stride
        for (let x = 0; x < first; x += 1) out[line + x] = (data[from + x]! + (out[prev + x]! >> 1)) & 0xff
        for (let x = step; x < stride; x += 1)
          out[line + x] = (data[from + x]! + ((out[line + x - step]! + out[prev + x]!) >> 1)) & 0xff
      }
    } else if (kind === 4) {
      if (row === 0) {
        for (let x = 0; x < first; x += 1) out[line + x] = data[from + x]! & 0xff
        for (let x = step; x < stride; x += 1) out[line + x] = (data[from + x]! + out[line + x - step]!) & 0xff
      } else {
        const prev = line - stride
        for (let x = 0; x < first; x += 1) out[line + x] = (data[from + x]! + out[prev + x]!) & 0xff
        for (let x = step; x < stride; x += 1)
          out[line + x] = (data[from + x]! + paeth(out[line + x - step]!, out[prev + x]!, out[prev + x - step]!)) & 0xff
      }
    } else {
      const copy = Math.min(stride, Math.max(0, data.length - from))
      if (copy > 0) out.set(data.subarray(from, from + copy), line)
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
  const bits = channels * depth
  const step = Math.max(1, bits >> 3)
  const keyed = color === 0 || color === 2 ? transparency : undefined
  if (!interlaced && depth === 8 && color === 6) {
    return { width, height, rgba: unfilter(data, 0, height, width * 4, 4) }
  }
  const rgba = new Uint8Array(width * height * 4)
  if (!interlaced && depth === 8 && color === 2 && (keyed === undefined || keyed.length < 6)) {
    const lines = unfilter(data, 0, height, width * 3, 3)
    const count = width * height
    for (let i = 0, src = 0, dst = 0; i < count; i += 1, src += 3, dst += 4) {
      rgba[dst] = lines[src]!
      rgba[dst + 1] = lines[src + 1]!
      rgba[dst + 2] = lines[src + 2]!
      rgba[dst + 3] = 255
    }
    return { width, height, rgba }
  }
  const max = (1 << Math.min(depth, 8)) - 1
  const scale = (value: number) => (depth >= 8 ? value : Math.round((value * 255) / max))
  const hasKey = keyed !== undefined && keyed.length >= channels * 2
  const key0 = hasKey ? (keyed[0]! << 8) | keyed[1]! : -1
  const key1 = hasKey && channels > 1 ? (keyed[2]! << 8) | keyed[3]! : -1
  const key2 = hasKey && channels > 2 ? (keyed[4]! << 8) | keyed[5]! : -1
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
    if (hasKey) {
      if (channels === 1) {
        if (raw16(line, x, 0) === key0) a = 0
      } else if (raw16(line, x, 0) === key0 && raw16(line, x, 1) === key1 && raw16(line, x, 2) === key2) a = 0
    }
    const out = target * 4
    rgba[out] = r
    rgba[out + 1] = g
    rgba[out + 2] = b
    rgba[out + 3] = a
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
  const table = new Float64Array(256)
  for (let i = 0; i < 256; i += 1) {
    let value = i / 255
    if (exposure !== undefined) value = clamp(value * (1 + exposure))
    if (contrast !== undefined) value = clamp((value - 0.5) * (1 + contrast) + 0.5)
    table[i] = value
  }
  if (saturation === undefined) {
    const bytes = new Uint8Array(256)
    for (let i = 0; i < 256; i += 1) bytes[i] = Math.round(table[i]! * 255)
    for (let at = 0; at < rgba.length; at += 4) {
      rgba[at] = bytes[rgba[at]!]!
      rgba[at + 1] = bytes[rgba[at + 1]!]!
      rgba[at + 2] = bytes[rgba[at + 2]!]!
    }
    return { ...pixels, rgba }
  }
  const s = 1 + saturation
  const m00 = 0.213 + 0.787 * s
  const m01 = 0.715 - 0.715 * s
  const m02 = 0.072 - 0.072 * s
  const m10 = 0.213 - 0.213 * s
  const m11 = 0.715 + 0.285 * s
  const m12 = 0.072 - 0.072 * s
  const m20 = 0.213 - 0.213 * s
  const m21 = 0.715 - 0.715 * s
  const m22 = 0.072 + 0.928 * s
  for (let at = 0; at < rgba.length; at += 4) {
    const r = table[rgba[at]!]!
    const g = table[rgba[at + 1]!]!
    const b = table[rgba[at + 2]!]!
    rgba[at] = Math.round(clamp(m00 * r + m01 * g + m02 * b) * 255)
    rgba[at + 1] = Math.round(clamp(m10 * r + m11 * g + m12 * b) * 255)
    rgba[at + 2] = Math.round(clamp(m20 * r + m21 * g + m22 * b) * 255)
  }
  return { ...pixels, rgba }
}
