import { createCanvas } from "@napi-rs/canvas"
import { zipSync } from "fflate"
import sharp from "sharp"
import { afterEach, describe, expect, it, vi } from "vitest"

import { opaquePng, zipParts } from "./picture-png.js"

const [width, height] = [1280, 720]

function painted(kind: "words" | "gradient" | "photo") {
  const canvas = createCanvas(width, height)
  const context = canvas.getContext("2d")
  context.fillStyle = "white"
  context.fillRect(0, 0, width, height)
  if (kind === "gradient") {
    const shade = context.createLinearGradient(0, 0, width, height)
    shade.addColorStop(0, "navy")
    shade.addColorStop(1, "orange")
    context.fillStyle = shade
    context.fillRect(0, 0, width, height)
  }
  if (kind === "photo") {
    const image = context.createImageData(width, height)
    image.data.forEach((_, at) => {
      const x = (at >> 2) % width
      const y = Math.floor((at >> 2) / width)
      const grain = ((at * 7919) % 13) - 6
      image.data[at] = at % 4 === 3 ? 255 : 128 + 90 * Math.sin((x * (1 + (at % 4))) / 90 + y / 70) + grain
    })
    context.putImageData(image, 0, 0)
  }
  context.fillStyle = "black"
  for (let line = 0; line < 12; line += 1)
    context.fillText("Revenue grew in every region ".repeat(6), 40, 60 + line * 40)
  const { data } = context.getImageData(0, 0, width, height)
  return { rgba: new Uint8Array(data.buffer), before: canvas.toBuffer("image/png") }
}

function chunksOf(png: Uint8Array): readonly string[] {
  const bytes = Buffer.from(png)
  const names: string[] = []
  for (let at = 8; at < bytes.length; at += 12 + bytes.readUInt32BE(at))
    names.push(bytes.toString("latin1", at + 4, at + 8))
  return [...new Set(names)]
}

describe("a slide packed as a PNG", () => {
  it.each(["words", "gradient", "photo"] as const)(
    "keeps every pixel of %s, says its colours are sRGB, and is no larger than the canvas's own PNG",
    async (kind) => {
      const { rgba, before } = painted(kind)
      const png = await opaquePng({ width, height, rgba })
      expect(Buffer.from(await sharp(png).ensureAlpha().raw().toBuffer()).equals(rgba)).toBe(true)
      expect(chunksOf(png)).toEqual(["IHDR", "sRGB", "IDAT", "IEND"])
      expect(png.length).toBeLessThan(before.length * 1.05)
    },
  )
})

describe("a zip made one file at a time", () => {
  afterEach(() => vi.useRealTimers())

  it("is byte for byte the zip that holds the same files at once", () => {
    vi.useFakeTimers({ now: new Date("2026-05-04T10:00:00Z") })
    const files = { "Q3 1.png": new Uint8Array([1, 2, 3]), "Báo cáo 2.png": new Uint8Array(70_000).fill(7) }
    const zip = zipParts()
    const parts = Object.entries(files).map(([name, bytes]) => zip.file(name, bytes))
    expect(Buffer.concat([...parts, zip.end()]).equals(zipSync(files, { level: 0 }))).toBe(true)
  })
})
