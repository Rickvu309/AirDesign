import { describe, expect, it } from "vitest"
import { decodePng, filtered, type Pixels } from "./pixels.js"

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

const crc = (bytes: Uint8Array) => {
  let c = 0xffffffff
  for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const u32 = (value: number) => [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]

function chunk(type: string, body: Uint8Array): number[] {
  const typed = new Uint8Array([...type].map((char) => char.charCodeAt(0)).concat([...body]))
  return [...u32(body.length), ...typed, ...u32(crc(typed))]
}

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const out = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream("deflate"))
  return new Uint8Array(await new Response(out).arrayBuffer())
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

function encodeRows(rows: readonly Uint8Array[], step: number, filterFor: (row: number) => number): Uint8Array {
  const stride = rows[0]?.length ?? 0
  const out = new Uint8Array(rows.length * (stride + 1))
  for (let row = 0; row < rows.length; row += 1) {
    const kind = filterFor(row)
    const line = rows[row]!
    const prev = row > 0 ? rows[row - 1]! : undefined
    const at = row * (stride + 1)
    out[at] = kind
    for (let x = 0; x < stride; x += 1) {
      const raw = line[x]!
      const left = x >= step ? line[x - step]! : 0
      const up = prev === undefined ? 0 : prev[x]!
      const corner = prev !== undefined && x >= step ? prev[x - step]! : 0
      const guess =
        kind === 1 ? left : kind === 2 ? up : kind === 3 ? (left + up) >> 1 : kind === 4 ? paeth(left, up, corner) : 0
      out[at + 1 + x] = (raw - guess) & 0xff
    }
  }
  return out
}

async function makePng(options: {
  width: number
  height: number
  depth: number
  color: number
  interlaced?: boolean
  palette?: readonly number[]
  transparency?: readonly number[]
  raw: Uint8Array
}): Promise<Uint8Array> {
  const header = new Uint8Array([
    ...u32(options.width),
    ...u32(options.height),
    options.depth,
    options.color,
    0,
    0,
    options.interlaced ? 1 : 0,
  ])
  const extra: number[] = []
  if (options.palette !== undefined) extra.push(...chunk("PLTE", new Uint8Array(options.palette)))
  if (options.transparency !== undefined) extra.push(...chunk("tRNS", new Uint8Array(options.transparency)))
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...chunk("IHDR", header),
    ...extra,
    ...chunk("IDAT", await deflate(options.raw)),
    ...chunk("IEND", new Uint8Array()),
  ])
}

const clamp = (value: number) => Math.max(0, Math.min(1, value))

function referenceFiltered(
  pixels: Pixels,
  filters: { exposure?: number; contrast?: number; saturation?: number } | undefined,
): Pixels {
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

describe("pixels", () => {
  it("matches exact per-channel filtering across exposure, contrast, and saturation combinations", () => {
    const width = 32
    const height = 32
    const rgba = new Uint8Array(width * height * 4)
    for (let i = 0; i < width * height; i += 1) {
      rgba[i * 4] = (i * 37) & 255
      rgba[i * 4 + 1] = (i * 73 + 19) & 255
      rgba[i * 4 + 2] = (i * 151 + 113) & 255
      rgba[i * 4 + 3] = (i * 29) & 255
    }
    const source: Pixels = { width, height, rgba }
    expect(filtered(source, undefined)).toBe(source)
    const cases = [
      { exposure: 0.35 },
      { exposure: -0.4 },
      { contrast: 0.5 },
      { contrast: -0.6 },
      { saturation: -1 },
      { saturation: 0.8 },
      { exposure: 0.25, contrast: 0.3 },
      { exposure: -0.2, contrast: 0.45, saturation: -0.55 },
      { exposure: 0.9, contrast: 0.9, saturation: 1.2 },
    ]
    for (const filters of cases) {
      const got = filtered(source, filters)
      const want = referenceFiltered(source, filters)
      expect(got.rgba).toEqual(want.rgba)
      expect(got.rgba).not.toBe(source.rgba)
    }
  })

  it("decodes 8-bit RGBA and RGB PNGs across all five scanline filters", async () => {
    const width = 9
    const height = 10
    const rgbaRows = Array.from({ length: height }, (_, y) => {
      const row = new Uint8Array(width * 4)
      for (let x = 0; x < width; x += 1) {
        row[x * 4] = (x * 29 + y * 17) & 255
        row[x * 4 + 1] = (x * 53 + y * 31) & 255
        row[x * 4 + 2] = (x * 97 + y * 43) & 255
        row[x * 4 + 3] = (x + y) % 3 === 0 ? 120 : 255
      }
      return row
    })
    for (const startFilter of [0, 1, 2, 3, 4]) {
      const png = await makePng({
        width,
        height,
        depth: 8,
        color: 6,
        raw: encodeRows(rgbaRows, 4, (row) => (row + startFilter) % 5),
      })
      const decoded = await decodePng(png)
      expect(decoded.width).toBe(width)
      expect(decoded.height).toBe(height)
      const expected = new Uint8Array(width * height * 4)
      rgbaRows.forEach((row, y) => expected.set(row, y * width * 4))
      expect(decoded.rgba).toEqual(expected)
    }

    const rgbRows = Array.from({ length: height }, (_, y) => {
      const row = new Uint8Array(width * 3)
      for (let x = 0; x < width; x += 1) {
        row[x * 3] = (x * 19 + y * 13) & 255
        row[x * 3 + 1] = (x * 41 + y * 23) & 255
        row[x * 3 + 2] = (x * 67 + y * 59) & 255
      }
      return row
    })
    const rgbPng = await makePng({
      width,
      height,
      depth: 8,
      color: 2,
      raw: encodeRows(rgbRows, 3, (row) => row % 5),
    })
    const decodedRgb = await decodePng(rgbPng)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const at = (y * width + x) * 4
        expect([...decodedRgb.rgba.subarray(at, at + 4)]).toEqual([
          rgbRows[y]![x * 3]!,
          rgbRows[y]![x * 3 + 1]!,
          rgbRows[y]![x * 3 + 2]!,
          255,
        ])
      }
    }
  })

  it("decodes palette, grayscale, sub-byte, 16-bit, color-key transparency, and interlaced PNGs", async () => {
    const palettePng = await makePng({
      width: 4,
      height: 1,
      depth: 2,
      color: 3,
      palette: [255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30],
      transparency: [255, 128, 0],
      raw: new Uint8Array([0, (0 << 6) | (1 << 4) | (2 << 2) | 3]),
    })
    expect([...(await decodePng(palettePng)).rgba]).toEqual([
      255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0, 10, 20, 30, 255,
    ])

    const keyedRgbPng = await makePng({
      width: 2,
      height: 1,
      depth: 8,
      color: 2,
      transparency: [0, 10, 0, 20, 0, 30],
      raw: new Uint8Array([0, 10, 20, 30, 10, 20, 31]),
    })
    expect([...(await decodePng(keyedRgbPng)).rgba]).toEqual([10, 20, 30, 0, 10, 20, 31, 255])

    const grayKeyed16Png = await makePng({
      width: 2,
      height: 1,
      depth: 16,
      color: 0,
      transparency: [0x12, 0x34],
      raw: new Uint8Array([0, 0x12, 0x34, 0xab, 0x00]),
    })
    expect([...(await decodePng(grayKeyed16Png)).rgba]).toEqual([0x12, 0x12, 0x12, 0, 0xab, 0xab, 0xab, 255])

    const interlacedPng = await makePng({
      width: 2,
      height: 2,
      depth: 8,
      color: 4,
      interlaced: true,
      raw: new Uint8Array([0, 10, 200, 0, 20, 210, 0, 30, 220, 40, 230]),
    })
    expect([...(await decodePng(interlacedPng)).rgba]).toEqual([
      10, 10, 10, 200, 20, 20, 20, 210, 30, 30, 30, 220, 40, 40, 40, 230,
    ])
  })
})
