import sharp from "sharp"
import { expect, test } from "vitest"

import { cutOutSide, type Matte } from "./cut-out.ts"
import type { Fill } from "./erase.ts"
import type { Runs } from "./models.ts"
import type { PhotoDone } from "./photo-wire.ts"
import { photoWork } from "./photo-work.ts"
import { screenOf } from "./testing/screen.ts"

type Colour = readonly [number, number, number]
type At = (x: number, y: number) => Colour

const width = 640
const height = 400

const raw = (at: At, wide = width, high = height) =>
  Buffer.from(Array.from({ length: wide * high }, (_, each) => at(each % wide, Math.floor(each / wide))).flat())

const pngOf = (at: At, wide = width, high = height) =>
  sharp(raw(at, wide, high), { raw: { width: wide, height: high, channels: 3 } })
    .png()
    .toBuffer()

const read = async (done: PhotoDone) => {
  if (!("png" in done)) throw new Error(JSON.stringify(done))
  const { data, info } = await sharp(done.png).raw().toBuffer({ resolveWithObject: true })
  const at = (x: number, y: number) => [
    ...data.subarray((y * info.width + x) * info.channels, (y * info.width + x + 1) * info.channels),
  ]
  return { data, info, at }
}

const noFill: Fill = async () => Promise.reject(new Error("no fill asked"))
const noMatte: Matte = async () => Promise.reject(new Error("no matte asked"))

const noRead: Runs = async () => Promise.reject(new Error("no place asked"))

const noWords = async () => Promise.reject(new Error("no split asked"))

const matteOf =
  (at: (x: number, y: number) => number, seen?: (image: Uint8ClampedArray) => void): Matte =>
  async (image) => {
    seen?.(image)
    return Float32Array.from({ length: cutOutSide ** 2 }, (_, each) =>
      at((each % cutOutSide) / cutOutSide, Math.floor(each / cutOutSide) / cutOutSide),
    )
  }

const front: Colour = [220, 40, 30]
const back: Colour = [20, 60, 200]
const soft = (x: number) => Math.min(1, Math.max(0, (x - 0.4) / 0.2))
const mixed = (share: number): Colour => [
  Math.round(front[0] * share + back[0] * (1 - share)),
  Math.round(front[1] * share + back[1] * (1 - share)),
  Math.round(front[2] * share + back[2] * (1 - share)),
]

test("a cut-out keeps the size, and its soft edge has the subject's colour and none of the background's", async () => {
  const image = await pngOf((x) => mixed(soft((x + 0.5) / width)))
  const cut = await read(
    await photoWork(
      { op: "cut-out", subject: "auto", image },
      { matte: matteOf(soft), fill: noFill, read: noRead, words: noWords },
    ),
  )
  expect([cut.info.width, cut.info.height, cut.info.channels]).toEqual([width, height, 4])
  expect([cut.at(40, 200)[3], cut.at(600, 200)[3]]).toEqual([0, 255])
  for (const x of [290, 320, 350]) {
    const [red, green, blue, opacity] = cut.at(x, 200)
    expect(opacity).toBeGreaterThan(20)
    expect(opacity).toBeLessThan(235)
    expect(Math.abs(red! - front[0])).toBeLessThan(12)
    expect(Math.abs(green! - front[1])).toBeLessThan(12)
    expect(Math.abs(blue! - front[2])).toBeLessThan(12)
  }
})

test("with a box the model sees that part with room around it, and nothing beyond is kept", async () => {
  const image = await pngOf((x) => (x < 320 ? front : back))
  let sight: Uint8ClampedArray | undefined
  const matte = matteOf(
    () => 1,
    (seen) => (sight = seen),
  )
  const cut = await read(
    await photoWork(
      { op: "cut-out", subject: "auto", box: { x: 0.6, y: 0.25, w: 0.2, h: 0.5 }, image },
      { matte, fill: noFill, read: noRead, words: noWords },
    ),
  )
  expect([...(sight?.subarray(0, 3) ?? [])]).toEqual([...back])
  expect([cut.at(100, 200)[3], cut.at(360, 200)[3], cut.at(448, 200)[3], cut.at(560, 200)[3]]).toEqual([0, 0, 255, 0])
  expect([cut.at(448, 60)[3], cut.at(448, 80)[3], cut.at(448, 340)[3]]).toEqual([0, 255, 0])
})

const rim = (x: number, y: number) =>
  Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) < 0.45 && Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) > 0.37
test.each([
  ["a neighbour that stands mostly outside", (x: number) => x < 0.1 || (x > 0.2 && x < 0.95), [0, 255, 255]],
  ["a neighbour that reaches far inside", (x: number) => x < 0.25 || (x > 0.3 && x < 0.95), [0, 255, 255]],
  ["nothing of the only thing, though most of it stands outside", rim, [0, 0, 255, 255]],
])("with a box the cut-out leaves out %s", async (_, things, opacity) => {
  const cut = await read(
    await photoWork(
      { op: "cut-out", subject: "auto", box: { x: 0.4, y: 0.25, w: 0.4, h: 0.5 }, image: await pngOf(() => front) },
      { matte: matteOf((x, y) => (things(x, y) ? 1 : 0)), fill: noFill, read: noRead, words: noWords },
    ),
  )
  expect([230, 400, 528, 240].slice(0, opacity.length).map((x) => cut.at(x, 200)[3])).toEqual(opacity)
})

test("what was already see-through stays see-through", async () => {
  const image = await sharp(await pngOf(() => front))
    .ensureAlpha(0.5)
    .png()
    .toBuffer()
  const cut = await read(
    await photoWork(
      { op: "cut-out", subject: "auto", image },
      { matte: matteOf(() => 1), fill: noFill, read: noRead, words: noWords },
    ),
  )
  expect(cut.at(320, 200)[3]).toBeGreaterThan(125)
  expect(cut.at(320, 200)[3]).toBeLessThan(130)
})

test("a picture in which nothing is found is refused for its subject", async () => {
  const image = await pngOf(() => front)
  expect(
    await photoWork(
      { op: "cut-out", subject: "auto", image },
      { matte: matteOf(() => 0.3), fill: noFill, read: noRead, words: noWords },
    ),
  ).toEqual({ refusal: "subject" })
})

const speckled: At = (x, y) => [(x * 7 + y * 13) % 256, (x * 3 + y * 5) % 256, (x * y) % 256]
const hole = (x: number, y: number) => x >= 100 && x < 140 && y >= 100 && y < 140
const green: Fill = async (image) =>
  image.map((_, at) => (at >= image.length / 3 && at < (image.length * 2) / 3 ? 255 : 0))

test("an erase fills the hole and leaves every other pixel exactly as it came", async () => {
  const image = await pngOf(speckled)
  const mask = await pngOf((x, y) => (hole(x, y) ? [255, 255, 255] : [0, 0, 0]))
  const done = await read(
    await photoWork({ op: "erase", image, mask }, { matte: noMatte, fill: green, read: noRead, words: noWords }),
  )
  expect([done.info.width, done.info.height, done.info.channels]).toEqual([width, height, 3])
  expect(done.at(120, 120)).toEqual([0, 255, 0])
  const before = raw(speckled)
  const changed: string[] = []
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const near = x >= 91 && x < 149 && y >= 91 && y < 149
      if (!near && done.at(x, y).some((value, each) => value !== before[(y * width + x) * 3 + each]))
        changed.push(`${String(x)},${String(y)}`)
    }
  expect(changed).toEqual([])
})

test("each separate hole is filled from its own part of the picture", async () => {
  const image = await pngOf(speckled, 1400, 600)
  const mask = await pngOf(
    (x, y) => (((x > 100 && x < 130) || (x > 1200 && x < 1230)) && y > 200 && y < 240 ? [255, 255, 255] : [0, 0, 0]),
    1400,
    600,
  )
  let asked = 0
  const fill: Fill = async (picture) => {
    asked += 1
    return picture.map(() => asked * 100)
  }
  const done = await read(
    await photoWork({ op: "erase", image, mask }, { matte: noMatte, fill, read: noRead, words: noWords }),
  )
  expect([done.at(115, 220), done.at(1215, 220)]).toEqual([
    [100, 100, 100],
    [200, 200, 200],
  ])
})

test("an empty mask gives the picture back without any model", async () => {
  const image = await pngOf(speckled)
  const mask = await pngOf(() => [0, 0, 0])
  const done = await read(
    await photoWork({ op: "erase", image, mask }, { matte: noMatte, fill: noFill, read: noRead, words: noWords }),
  )
  expect(done.data.equals(raw(speckled))).toBe(true)
})

test("a mask of another size, a body that is no picture and a picture with too many pixels are refused", async () => {
  const engines = { matte: noMatte, fill: noFill, read: noRead, words: noWords }
  const image = await pngOf(() => front)
  const mask = await pngOf(() => front, 10, 10)
  const huge = await sharp({ create: { width: 10_000, height: 4_001, channels: 3, background: "black" } })
    .png()
    .toBuffer()
  const long = await sharp({ create: { width: 40_000, height: 10, channels: 3, background: "black" } })
    .png()
    .toBuffer()
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')
  const cut = (bytes: Uint8Array) => photoWork({ op: "cut-out", subject: "auto", image: bytes }, engines)
  expect(await photoWork({ op: "erase", image, mask }, engines)).toEqual({ refusal: "mask" })
  expect(await cut(Buffer.from("words"))).toEqual({ refusal: "picture" })
  expect(await cut(svg)).toEqual({ refusal: "picture" })
  expect(await cut(huge)).toEqual({ refusal: "size" })
  expect(await photoWork({ op: "erase", image: long, mask: long }, engines)).toEqual({ refusal: "size" })
})

test("a split of a part is told in that part's own pixels, with its cut-outs on a sheet", async () => {
  const shapes = `<rect width="800" height="400" fill="white"/>
    <path transform="translate(520 60)" d="M24 0 L31 17 L48 18 L35 30 L39 48 L24 38 L9 48 L13 30 L0 18 L17 17Z" fill="rgb(220,60,40)"/>`
  const { picture, runs } = await screenOf(shapes, [], 800, 400)
  const image = await sharp(picture.rgb, { raw: { width: 800, height: 400, channels: 3 } })
    .png()
    .toBuffer()
  const done = await photoWork(
    { op: "split", image, words: [], crop: { x: 0.5, y: 0, w: 0.5, h: 1 } },
    { matte: noMatte, fill: noFill, read: noRead, words: async () => runs },
  )
  if (!("split" in done)) throw new Error(JSON.stringify(done))
  const { width: wide, height: high, layers, sheets } = done.split
  expect([wide, high]).toEqual([400, 400])
  const star = layers.find((layer) => layer.kind === "picture")!
  expect(star).toMatchObject({ box: { x: 119, y: 59, w: 50, h: 50 }, sheet: 0 })
  const sheet = await read({ png: sheets[0]! })
  const { x, y, w, h } = star.crop
  const middle = sheet.at(Math.round((x + w / 2) * sheet.info.width), Math.round((y + h / 2) * sheet.info.height))
  expect(middle).toEqual([220, 60, 40, 255])
})

test("a page taller than a photo may be is split, and a large photo on it stays under the size a deck can keep", async () => {
  const [wide, high] = [1_400, 4_400]
  const rgb = new Uint8Array(wide * high * 3).fill(255)
  let grain = 1
  for (let at = 100 * wide * 3; at < 1_640 * wide * 3; at += 1) {
    grain = (grain * 48_271) % 2_147_483_647
    rgb[at] = grain % 200
  }
  const image = await sharp(rgb, { raw: { width: wide, height: high, channels: 3 } })
    .png({ compressionLevel: 1 })
    .toBuffer()
  const { runs } = await screenOf("", [], wide, high)
  const done = await photoWork(
    { op: "split", image, words: [] },
    { matte: noMatte, fill: noFill, read: noRead, words: async () => runs },
  )
  if (!("split" in done)) throw new Error(JSON.stringify(done))
  expect(done.split).toMatchObject({ width: wide, height: high })
  expect(done.split.layers.some((layer) => layer.kind === "picture" && layer.role === "photo")).toBe(true)
  expect(done.split.sheets.map((sheet) => sheet.length < 6_000_000)).toEqual([true])
  const part = await photoWork(
    { op: "split", image: done.split.sheets[0]!, words: [], crop: { x: 0, y: 0, w: 0.05, h: 0.05 } },
    { matte: noMatte, fill: noFill, read: noRead, words: async () => runs },
  )
  expect(part).toMatchObject({ split: { clear: true } })
}, 30_000)
