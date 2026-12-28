import { expect, test } from "vitest"

import { splitIn } from "./split/answer.ts"
import type { Bitmap, Rgb } from "./split/kinds.ts"
import { screenOf, type Written } from "./testing/screen.ts"

const [width, height] = [640, 400]
const ink: Rgb = [24, 28, 40]
const names = [
  "Ana",
  "Banana",
  "Orange tea",
  "Harbor Bakery",
  "Thanks to everybody",
  "Harbor Bakery is open today",
  "The whole list of all orders of today",
  "Nobody has to look at more than one page of orders",
]
const listOf = (size: number, sure = 1): Written[] =>
  names.map((text, at) => ({ text, x: 64, baseline: 60 + at * 40, size, weight: 400, colour: ink, sure }))
const page = `<rect width="640" height="400" fill="rgb(240,242,246)"/>`

const grainy = ({ rgb, ...size }: Bitmap, by: number): Bitmap => ({
  ...size,
  rgb: rgb.map((value, at) => {
    const cell = Math.floor(at / 3)
    return Math.min(255, Math.max(0, value + ((Math.imul(cell, 2_654_435_761) >>> 24) % (2 * by + 1)) - by))
  }),
})

const softer = ({ rgb, width: across, height: down }: Bitmap): Bitmap => ({
  width: across,
  height: down,
  rgb: rgb.map((_, at) => {
    let [sum, count] = [0, 0]
    for (let step = -1; step <= 1; step += 1)
      for (let row = -1; row <= 1; row += 1) {
        const value = rgb[at + step * 3 + row * across * 3]
        if (value === undefined) continue
        sum += value
        count += 1
      }
    return Math.round(sum / count)
  }),
})

type Shown = {
  readonly as?: (picture: Bitmap) => Bitmap
  readonly said?: readonly string[]
  readonly back?: string
  readonly lean?: number
}

const read = async (lines: readonly Written[], { as, said = [], back = page, lean }: Shown = {}) => {
  const { picture, runs } = await screenOf(back, lines, width, height, lean)
  const shown = as === undefined ? picture : { ...as(picture), opacity: undefined }
  const { trouble, layers } = await splitIn(shown, runs, said)
  return { trouble, words: layers.flatMap((layer) => (layer.kind === "words" ? [layer.text] : [])) }
}

test("a clear screenshot has nothing to say about itself", async () => {
  const { trouble, words } = await read(listOf(16))
  expect(trouble).toBeUndefined()
  expect(words).toContain("Harbor Bakery")
})

test("a picture with soft letters is a photo of a screen, and only given words become text", async () => {
  expect(await read(listOf(16), { as: softer })).toEqual({ trouble: "photo", words: [] })
  const said = ["Harbor Bakery"]
  expect(await read(listOf(16), { as: softer, said })).toEqual({ trouble: "photo", words: said })
})

test("sharp letters on grain or on a colour that runs into another are no photo", async () => {
  const run = `<defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="rgb(255,240,220)"/><stop offset="1" stop-color="rgb(190,215,255)"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/>`
  expect((await read(listOf(16), { back: run })).trouble).toBeUndefined()
  expect((await read(listOf(16), { as: (picture) => grainy(picture, 2) })).trouble).toBeUndefined()
})

test("lines that all lean the same way are a photo taken at an angle, also when nothing on it can be read", async () => {
  const lines = (sure: number) =>
    Array.from({ length: 9 }, (_, at) => ({ ...listOf(12, sure)[5]!, baseline: 60 + at * 32 }))
  expect(await read(lines(1), { lean: 0.05, as: softer })).toEqual({ trouble: "angled", words: [] })
  expect((await read(lines(0.1), { lean: -0.05, as: softer })).trouble).toBe("angled")
  expect((await read(lines(1), { lean: 0.005, as: softer })).trouble).toBe("photo")
})

test("sharp words whose shapes seem to lean, as short words with a tail do, are no photo", async () => {
  const lines = Array.from({ length: 9 }, (_, at) => ({ ...listOf(12)[5]!, baseline: 60 + at * 32 }))
  expect((await read(lines, { lean: 0.05 })).trouble).toBeUndefined()
})

test("small words that can't be read for sure make a picture too small, small words that can don't", async () => {
  expect(await read(listOf(8, 0.6))).toMatchObject({ trouble: "small", words: [] })
  expect((await read(listOf(8))).trouble).toBeUndefined()
})

test.each(["sso", "Os", "lan"])("%s could be other letters, so it is never guessed", async (text) => {
  const lines = [...listOf(16), { text, x: 400, baseline: 60, size: 16, weight: 400, colour: ink } as const]
  expect((await read(lines)).words).not.toContain(text)
  expect((await read(lines, { said: [text] })).words).toContain(text)
})

test.each([13, 14, 15])("a thin first letter, paler at %i pixels than the rest, stays in its word", async (size) => {
  const places = [64, 64.25, 64.5, 64.75]
  const lines = places.map((x, at) => ({ ...listOf(size)[3]!, text: "Invoice", x, baseline: 60 + at * 40 }))
  const { picture, runs } = await screenOf(page, lines, width, height)
  const { layers } = await splitIn(picture, runs, [])
  const starts = layers.flatMap(({ kind, box }) => (kind === "shape" ? [] : [box.x]))
  expect(starts).toHaveLength(places.length)
  for (const x of starts) expect(x).toBeLessThan(68)
})

test("a pale line that stands in front of a word is no letter of it", async () => {
  const lines = ["Orders", "Notes", "Hall"].map((text, at) => ({
    ...listOf(14)[3]!,
    text,
    x: 69,
    baseline: 60 + at * 40,
  }))
  const { picture, runs } = await screenOf(page, lines, width, height)
  for (const { baseline } of lines)
    for (let y = baseline - 12; y < baseline + 2; y += 1)
      picture.rgb.set([201, 206, 216], (Math.round(y) * picture.width + 64) * 3)
  const { layers } = await splitIn(picture, runs, [])
  expect(layers.flatMap((part) => (part.kind === "words" ? [part.text] : []))).toEqual(["Orders", "Notes", "Hall"])
})
