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

const read = async (lines: readonly Written[], grain = 0, said: readonly string[] = []) => {
  const { picture, runs } = await screenOf(page, lines, width, height)
  const shown = grain === 0 ? picture : { ...grainy(picture, grain), opacity: undefined }
  const { trouble, layers } = await splitIn(shown, runs, said)
  return { trouble, words: layers.flatMap((layer) => (layer.kind === "words" ? [layer.text] : [])) }
}

test("a clear screenshot has nothing to say about itself", async () => {
  const { trouble, words } = await read(listOf(16))
  expect(trouble).toBeUndefined()
  expect(words).toContain("Harbor Bakery")
})

test("a picture with grain behind every word is a photo of a screen, and only given words become text", async () => {
  expect(await read(listOf(16), 2)).toEqual({ trouble: "photo", words: [] })
  expect(await read(listOf(16), 2, ["Harbor Bakery"])).toEqual({ trouble: "photo", words: ["Harbor Bakery"] })
})

test("words a few pixels high are too small to trust", async () => {
  expect(await read(listOf(8))).toMatchObject({ trouble: "small", words: [] })
})

test("a word that looks the same in capitals is never guessed", async () => {
  const lines = [...listOf(16), { text: "sso", x: 400, baseline: 60, size: 16, weight: 400, colour: ink } as const]
  expect((await read(lines)).words).not.toContain("sso")
  expect((await read(lines, 0, ["sso"])).words).toContain("sso")
})
