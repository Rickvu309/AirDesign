import { describe, expect, it } from "vitest"
import { embeddedPng, embeddedPngLimits } from "./embedded-png.js"
import { readPaint } from "./paint.js"

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

function base64(bytes: readonly number[]): string {
  let text = ""
  for (let at = 0; at < bytes.length; at += 3) {
    const [a = 0, b = 0, c = 0] = bytes.slice(at, at + 3)
    const held = (a << 16) | (b << 8) | c
    const kept = Math.min(4, bytes.length - at + 1)
    for (let index = 0; index < 4; index += 1) text += index < kept ? alphabet[(held >> (18 - index * 6)) & 63] : "="
  }
  return text
}

function crc(bytes: readonly number[]): number {
  let c = 0xffffffff
  for (const byte of bytes) {
    c ^= byte
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  return (c ^ 0xffffffff) >>> 0
}

const word = (value: number) => [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]

function chunk(kind: string, data: readonly number[], broken = false): number[] {
  const typed = [...kind].map((letter) => letter.charCodeAt(0))
  return [...word(data.length), ...typed, ...data, ...word((crc([...typed, ...data]) ^ (broken ? 1 : 0)) >>> 0)]
}

function stored(raw: readonly number[]): number[] {
  let a = 1
  let b = 0
  for (const byte of raw) {
    a = (a + byte) % 65521
    b = (b + a) % 65521
  }
  const length = raw.length
  return [
    0x78,
    0x01,
    1,
    length & 255,
    length >> 8,
    ~length & 255,
    (~length >> 8) & 255,
    ...raw,
    ...word(((b << 16) | a) >>> 0),
  ]
}

type Made = {
  width?: number
  height?: number
  header?: readonly number[]
  extra?: readonly number[]
  broken?: boolean
  tail?: readonly number[]
}

function png(made: Made = {}): number[] {
  const width = made.width ?? 2
  const height = made.height ?? 2
  const rows = Array.from({ length: Math.min(height, 2) }, () => [
    1,
    ...Array<number>(Math.min(width, 2) * 4).fill(200),
  ])
  return [
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...chunk("IHDR", [...word(width), ...word(height), ...(made.header ?? [8, 6, 0, 0, 0])]),
    ...(made.extra ?? []),
    ...chunk("IDAT", stored(rows.flat()), made.broken),
    ...chunk("IEND", []),
    ...(made.tail ?? []),
  ]
}

const url = (bytes: readonly number[]) => `data:image/png;base64,${base64(bytes)}`
function loose(bytes: readonly number[]): string {
  const text = base64(bytes)
  const last = text.indexOf("=") - 1
  if (last < 0) throw new Error("needs padding")
  return `data:image/png;base64,${text.slice(0, last)}${alphabet[alphabet.indexOf(text[last]!) | 1]!}${text.slice(last + 1)}`
}

const image = (asset: string) => readPaint({ kind: "image", asset, fit: "fill" })

describe("embedded PNG", () => {
  it("keeps a bounded 8-bit RGBA PNG and its bytes", () => {
    const bytes = png()
    expect([...(embeddedPng(url(bytes)) ?? [])]).toEqual(bytes)
    expect(image(url(bytes))).toEqual({ kind: "image", asset: url(bytes), fit: "fill" })
    expect(embeddedPng(url(png({ width: 1600, height: 1600 })))).not.toBeNull()
  })

  it.each<[string, string]>([
    ["RGB colour", url(png({ header: [8, 2, 0, 0, 0] }))],
    ["16-bit depth", url(png({ header: [16, 6, 0, 0, 0] }))],
    ["interlace", url(png({ header: [8, 6, 0, 0, 1] }))],
    ["too wide", url(png({ width: 1601 }))],
    ["too tall", url(png({ height: 1601 }))],
    ["no pixels", url(png({ width: 0 }))],
    ["an ancillary chunk", url(png({ extra: chunk("tEXt", [65, 0, 66]) }))],
    ["a palette", url(png({ extra: chunk("PLTE", [0, 0, 0]) }))],
    ["a broken checksum", url(png({ broken: true }))],
    ["bytes after IEND", url(png({ tail: [0] }))],
    ["no IDAT", url([...png().slice(0, 33), ...chunk("IEND", [])])],
    ["a JPEG", url([0xff, 0xd8, 0xff, 0xe0])],
    ["whitespace", url(png()).replace("base64,", "base64, ")],
    ["unpadded letters", url(png()).replace(/=+$/, "")],
    ["non-canonical padding bits", loose(png())],
    ["an SVG", "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="],
    ["HTML", "data:text/html,<script>alert(1)</script>"],
    ["a bare data prefix", "data:"],
  ])("refuses %s", (_, asset) => {
    expect(embeddedPng(asset)).toBeNull()
    expect(() => image(asset)).toThrow()
  })

  it("refuses an embedded PNG past the character limit before decoding it", () => {
    const long = url(png({ extra: chunk("IDAT", Array<number>(embeddedPngLimits.chars).fill(0)) }))
    expect(long.length).toBeGreaterThan(embeddedPngLimits.chars)
    expect(embeddedPng(long)).toBeNull()
    expect(() => image(long)).toThrow()
  })

  it("leaves short stored asset ids as they were", () => {
    const sha = "a".repeat(64)
    expect(image(sha)).toEqual({ kind: "image", asset: sha, fit: "fill" })
    expect(embeddedPng(sha)).toBeNull()
    expect(() => image("x".repeat(129))).toThrow()
  })
})
