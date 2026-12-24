import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { unzipSync } from "fflate"
import sharp from "sharp"
import { afterAll, describe, expect, it } from "vitest"

import { FontSource } from "../platform/font-source.js"
import { pictureLimits, ServerPictures } from "./server-pictures.js"

const fonts = new FontSource(undefined, async () => {
  throw new Error("no network in this test")
})
const pictures = new ServerPictures({ ...pictureLimits, ms: 60_000 })
afterAll(() => pictures.close())

const [w, h] = [80, 160]
const corners = { red: [220, 30, 30], green: [30, 180, 60], blue: [30, 60, 220], white: [250, 250, 250] } as const
const upright = [corners.red, corners.green, corners.blue, corners.white] as const

const storedAt: Readonly<Record<number, (x: number, y: number) => readonly [number, number]>> = {
  1: (x, y) => [x, y],
  2: (x, y) => [w - 1 - x, y],
  3: (x, y) => [w - 1 - x, h - 1 - y],
  4: (x, y) => [x, h - 1 - y],
  5: (x, y) => [y, x],
  6: (x, y) => [y, w - 1 - x],
  7: (x, y) => [h - 1 - y, w - 1 - x],
  8: (x, y) => [h - 1 - y, x],
}

const later = Buffer.from("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>", "latin1")

function withLaterSegment(jpeg: Buffer): Buffer {
  const exifEnd = jpeg.indexOf("Exif\0\0", 0, "latin1") - 2
  const at = exifEnd + jpeg.readUInt16BE(exifEnd)
  const head = Buffer.from([0xff, 0xe1, 0, later.length + 2])
  return Buffer.concat([jpeg.subarray(0, at), head, later, jpeg.subarray(at)])
}

async function camera(orientation: number): Promise<Buffer> {
  const [width, height] = orientation >= 5 ? [h, w] : [w, h]
  const raw = Buffer.alloc(width * height * 3)
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const [sx, sy] = storedAt[orientation]!(x, y)
      raw.set(upright[(y < h / 2 ? 0 : 2) + (x < w / 2 ? 0 : 1)]!, (sy * width + sx) * 3)
    }
  const jpeg = await sharp(raw, { raw: { width, height, channels: 3 } })
    .withMetadata({ orientation })
    .jpeg({ quality: 100, chromaSubsampling: "4:4:4" })
    .toBuffer()
  return withLaterSegment(jpeg)
}

async function cornersOf(image: Uint8Array, area: { left: number; top: number; width: number; height: number }) {
  const { data, info } = await sharp(image).extract(area).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const at = (u: number, v: number) => {
    const from = (Math.floor(v * info.height) * info.width + Math.floor(u * info.width)) * 3
    const seen = [...data.subarray(from, from + 3)]
    const far = (color: readonly number[]) =>
      Math.max(...color.map((value, channel) => Math.abs(value - seen[channel]!)))
    return Object.entries(corners).find(([, color]) => far(color) < 25)?.[0] ?? seen
  }
  return [at(0.25, 0.25), at(0.75, 0.25), at(0.25, 0.75), at(0.75, 0.75)]
}

const names = ["red", "green", "blue", "white"]

async function exported(format: "png" | "pptx", photo: Buffer, paint: object, box: { w: number; h: number }) {
  const asset = "a".repeat(64)
  const made = doom.doomFromTree({
    theme: { ...testTheme, fonts: { heading: "Geist", body: "Geist" } },
    size: { w: 480, h: 270 },
    slides: [
      {
        children: [
          {
            type: "shape",
            props: {
              box: { x: 0, y: 0, ...box, rotation: 0, flipH: false, flipV: false },
              fills: [{ kind: "image", asset, fit: "fill", ...paint }],
            },
          },
        ],
      },
    ],
  } as never)
  const answer = await pictures.exportDeck({
    account: "one@example.com",
    fold: made.doom,
    format,
    slides: made.slides,
    sources: { fonts, asset: async () => new Uint8Array(photo) },
  })
  if (!("bytes" in answer)) throw new Error(JSON.stringify(answer))
  return answer.bytes
}

describe.each([1, 2, 3, 4, 5, 6, 7, 8])("a camera photo stored with orientation %i", (orientation) => {
  it("is painted upright once by the server, plain or with a colour change", async () => {
    const photo = await camera(orientation)
    expect(
      await cornersOf(await sharp(photo).autoOrient().toBuffer(), { left: 0, top: 0, width: w, height: h }),
    ).toEqual(names)
    for (const paint of [{}, { filters: { exposure: 0.01 } }]) {
      const png = await exported("png", photo, paint, { w, h })
      const scale = (await sharp(png).metadata()).width / 480
      const area = { left: 0, top: 0, width: Math.floor(w * scale), height: Math.floor(h * scale) }
      expect(await cornersOf(png, area)).toEqual(names)
    }
  }, 60_000)

  it("goes into a PPTX upright, cropped by its upright sides, with no camera tag to turn it again", async () => {
    const photo = await camera(orientation)
    const files = unzipSync(await exported("pptx", photo, {}, { w, h: w }))
    const media = Object.entries(files).filter(([name]) => name.startsWith("ppt/media/"))
    expect(media).toHaveLength(1)
    const [name, bytes] = media[0]!
    const { width, height, orientation: tag, format } = await sharp(bytes).metadata()
    expect([name.endsWith(".jpeg") || name.endsWith(".jpg"), format, width, height, tag ?? 1]).toEqual([
      true,
      "jpeg",
      w,
      h,
      1,
    ])
    expect(await cornersOf(bytes, { left: 0, top: 0, width: w, height: h })).toEqual(names)
    expect(new TextDecoder().decode(files["ppt/slides/slide1.xml"])).toContain(
      '<a:srcRect l="0" t="25000" r="0" b="25000"/>',
    )
    if (orientation === 1) expect(Buffer.from(bytes).equals(photo)).toBe(true)
  }, 60_000)
})
