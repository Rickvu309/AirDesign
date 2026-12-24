import sharp, { type Color, type Sharp } from "sharp"
import { describe, expect, test } from "vitest"

import type { Finished, FinishAsk, Shaded, Upright } from "./photo-asks.js"
import { photoWork } from "./photo-work.js"

type File = Extract<Finished, { readonly bytes: Uint8Array }>

const finish = async (ask: Omit<FinishAsk, "kind">) => (await photoWork({ kind: "finish", ...ask })) as File
const bytesOf = async (picture: Sharp) => new Uint8Array(await picture.toBuffer())
const plain = (width: number, height: number, background: Color, channels: 3 | 4 = 3) =>
  sharp({ create: { width, height, channels, background } })

async function pixel(bytes: Uint8Array, x: number, y: number) {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const at = (Math.round(y) * info.width + Math.round(x)) * 4
  return [...data.subarray(at, at + 4)]
}

const green = { r: 40, g: 160, b: 60 }
const block = (width: number, height: number) => plain(width, height, { r: 200, g: 60, b: 40 }).png().toBuffer()

describe("a finished photo", () => {
  test("is an upright JPEG with no metadata, whatever way the camera was held", async () => {
    const source = await bytesOf(
      plain(300, 200, green)
        .composite([{ input: await block(100, 50), left: 0, top: 0 }])
        .withMetadata({ orientation: 6 })
        .jpeg({ quality: 95 }),
    )
    const made = await finish({ source, recipe: { light: { exposure: 10 } } })
    const about = await sharp(made.bytes).metadata()
    expect([about.format, about.width, about.height, about.chromaSubsampling]).toEqual(["jpeg", 200, 300, "4:4:4"])
    expect([about.orientation, about.exif, about.icc, about.xmp]).toEqual([undefined, undefined, undefined, undefined])
    expect((await pixel(made.bytes, 190, 10))[0]).toBeGreaterThan(150)
    expect((await pixel(made.bytes, 10, 10))[0]).toBeLessThan(100)
  })

  test.each([-15, -4.2, 0.5, 9, 15])("straightened by %d degrees leaves no empty corner", async (straighten) => {
    const source = await bytesOf(plain(420, 260, { r: 250, g: 240, b: 230 }).jpeg({ quality: 95 }))
    const made = await finish({ source, recipe: { straighten } })
    expect(made.width / made.height).toBeCloseTo(420 / 260, 1)
    const { channels } = await sharp(made.bytes).stats()
    for (const { min } of channels) expect(min).toBeGreaterThan(220)
  })

  test("turns clockwise for more than 0 degrees", async () => {
    const line = await plain(400, 6, { r: 0, g: 0, b: 0 }).png().toBuffer()
    const source = await bytesOf(
      plain(400, 300, { r: 255, g: 255, b: 255 })
        .composite([{ input: line, left: 0, top: 147 }])
        .png(),
    )
    const { bytes, width, height } = await finish({ source, recipe: { straighten: 6 } })
    const drop = Math.tan((6 * Math.PI) / 180) * width * 0.4
    expect((await pixel(bytes, width * 0.9, height / 2 + drop))[0]).toBeLessThan(90)
    expect((await pixel(bytes, width * 0.1, height / 2 - drop))[0]).toBeLessThan(90)
  })

  test("keeps its see-through parts and their clean edges", async () => {
    const cut = await bytesOf(
      plain(300, 300, { r: 0, g: 0, b: 0, alpha: 0 }, 4)
        .composite([{ input: await block(120, 120), left: 90, top: 90 }])
        .png(),
    )
    const source = await bytesOf(plain(300, 300, green).jpeg())
    const made = await finish({ source, cut, recipe: { straighten: 5 } })
    expect(made.alpha).toBe(true)
    expect((await sharp(made.bytes).metadata()).format).toBe("png")
    expect((await pixel(made.bytes, 3, 3))[3]).toBe(0)
    const { data } = await sharp(made.bytes).raw().toBuffer({ resolveWithObject: true })
    for (let at = 0; at < data.length; at += 4) if (data[at + 3]! > 40) expect(data[at]).toBeGreaterThan(180)
  })

  test("keeps the see-through parts of a picture that something was erased from", async () => {
    const shape = await bytesOf(
      plain(200, 100, { r: 0, g: 0, b: 0, alpha: 0 }, 4)
        .composite([{ input: await block(100, 100), left: 0, top: 0 }])
        .png(),
    )
    const source = await bytesOf(plain(200, 100, green).png())
    const made = await finish({ source, shape, recipe: {} })
    expect(await pixel(made.bytes, 20, 20)).toEqual([40, 160, 60, 255])
    expect((await pixel(made.bytes, 180, 20))[3]).toBe(0)
  })

  test("is at most 4,096 pixels long and under the file limit", async () => {
    const wide = await bytesOf(plain(6_000, 1_000, green).jpeg())
    expect(await finish({ source: wide, recipe: { light: { exposure: 5 } } })).toMatchObject({ width: 4_096 })
    const noise = Uint8Array.from({ length: 2_400 * 2_400 * 4 }, (_, at) =>
      at % 4 === 3 && at < 40 ? 0 : (at * 7919) >> 3,
    )
    const cut = await bytesOf(sharp(noise, { raw: { width: 2_400, height: 2_400, channels: 4 } }).png())
    const made = await finish({ source: cut, cut, recipe: {} })
    expect(made.bytes.length).toBeLessThan(10_000_000)
    expect(made.alpha).toBe(true)
  }, 60_000)

  test("is the same photo when nothing in the recipe would show", async () => {
    const source = await bytesOf(plain(300, 200, { r: 128, g: 128, b: 128 }).jpeg())
    expect(await photoWork({ kind: "finish", source, recipe: {} })).toBe("same")
  })

  test("shows a wide-gamut photo in the colors it had", async () => {
    const source = await bytesOf(plain(60, 60, { r: 200, g: 90, b: 60 }).withIccProfile("p3").png())
    const made = await finish({ source, recipe: { straighten: 1 } })
    const [r, g, b] = await pixel(made.bytes, 20, 20)
    for (const [found, wanted] of [
      [r!, 200],
      [g!, 90],
      [b!, 60],
    ] as const)
      expect(Math.abs(found - wanted)).toBeLessThan(5)
  })
})

describe("a file that is not a still photo", () => {
  test("is refused", async () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')
    const frames = await bytesOf(
      sharp([await block(20, 20), await plain(20, 20, green).png().toBuffer()], { join: { animated: true } }).gif(),
    )
    for (const source of [svg, frames])
      expect(await photoWork({ kind: "finish", source, recipe: { light: "auto" } })).toEqual({ refusal: "picture" })
  })
})

describe("what the photo service is sent", () => {
  test("is an upright picture with a mask of the same size, white where to erase", async () => {
    const bytes = await bytesOf(plain(400, 200, green).withMetadata({ orientation: 8 }).jpeg())
    const marks = [
      { box: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 } },
      {
        points: [
          [0.1, 0.1],
          [0.3, 0.1],
        ] as [number, number][],
        width: 0.05,
      },
    ]
    const made = (await photoWork({ kind: "upright", bytes, marks })) as Extract<Upright, { bytes: Uint8Array }>
    expect(await sharp(made.bytes).metadata()).toMatchObject({ width: 200, height: 400, format: "jpeg" })
    expect(await sharp(made.mask).metadata()).toMatchObject({ width: 200, height: 400, format: "png" })
    const white = async (x: number, y: number) => (await pixel(made.mask!, x, y))[0]
    expect([await white(150, 300), await white(40, 40), await white(100, 100), await white(40, 60)]).toEqual([
      255, 255, 0, 0,
    ])
  })
})

describe("a ground shadow", () => {
  const cutOut = async (left: number, top: number) =>
    bytesOf(
      plain(400, 400, { r: 0, g: 0, b: 0, alpha: 0 }, 4)
        .composite([{ input: await block(160, 200), left, top }])
        .png(),
    )
  const shaded = async (bytes: Uint8Array, side: "left" | "right" = "left") =>
    (await photoWork({ kind: "shadow", bytes, side, strength: 1, ground: [1, 1, 1] })) as Shaded

  test("lies under the feet and falls away from the light", async () => {
    const bytes = await cutOut(120, 120)
    const left = await shaded(bytes, "left")
    const right = await shaded(bytes, "right")
    if ("refusal" in left || "refusal" in right) throw new Error("refused")
    const middle = ({ place }: typeof left) => place.x + place.w / 2
    expect(middle(left)).toBeGreaterThan(0.52)
    expect(middle(right)).toBeLessThan(0.48)
    expect(left.place.y).toBeLessThan(0.8)
    expect(left.place.y + left.place.h).toBeGreaterThan(0.8)
    expect((await sharp(left.bytes).metadata()).hasAlpha).toBe(true)
  }, 60_000)

  test("is refused for a photo with no see-through part, or a subject the frame cut", async () => {
    expect(await shaded(await bytesOf(plain(200, 200, green).png()))).toEqual({ refusal: "solid" })
    expect(await shaded(await cutOut(120, 200))).toEqual({ refusal: "cut" })
  })
})
