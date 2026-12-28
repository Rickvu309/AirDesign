import { expect, test } from "vitest"

import { splitIn } from "./split/answer.ts"
import { stepIn, withoutStep } from "./split/step.ts"
import type { Rgb } from "./split/kinds.ts"
import { lineBoxes } from "./split/words.ts"
import { screenOf, type Written } from "./testing/screen.ts"

const [width, height] = [640, 400]
const [ink, white]: Rgb[] = [
  [24, 28, 40],
  [255, 255, 255],
]
const plain = `<rect width="640" height="400" fill="white"/>`
const line = (text: string, more: Partial<Written> = {}): Written => ({
  text,
  x: 64,
  baseline: 84,
  size: 24,
  weight: 600,
  colour: ink!,
  ...more,
})

async function read(lines: readonly Written[], said: readonly string[] = [], ground = plain) {
  const { picture, runs } = await screenOf(ground, lines, width, height)
  const { layers } = await splitIn(picture, runs, said)
  return {
    words: layers.flatMap((layer) => (layer.kind === "words" ? [layer.text] : [])),
    unsure: layers.flatMap((layer) => (layer.kind === "picture" && layer.unsure === true ? [layer.text] : [])),
  }
}

test.for([
  ["another line of the same screen", "Invoice 8836", "Invoice 8886"],
  ["other digits", "Total $1,204", "Total $1,294"],
] as const)("a sure line is not changed to %s that was given", async ([, shown, given]) => {
  const { words } = await read([line(shown)], [given])
  expect(words).not.toContain(given)
})

test("a given line with one wrong mark never becomes text", async () => {
  const { words, unsure } = await read([line("Đơn hàng mới")], ["Đơn hàng mời"])
  expect(words).toEqual([])
  expect(unsure).toHaveLength(1)
})

test("marks that only the reader saw stay a picture, and become text once the line is given", async () => {
  const shown = [line("Đơn hàng mới")]
  expect(await read(shown)).toEqual({ words: [], unsure: ["Đơn hàng mới"] })
  expect(await read(shown, ["Đơn hàng mới"])).toEqual({ words: ["Đơn hàng mới"], unsure: [] })
})

test("words on a smooth change of colour become text", async () => {
  const fade = `<defs><linearGradient id="a"><stop offset="0" stop-color="rgb(40,80,220)"/><stop offset="1" stop-color="rgb(160,50,200)"/></linearGradient></defs><rect width="640" height="400" fill="url(#a)"/>`
  const { words } = await read([line("Ship every single week", { colour: white! })], [], fade)
  expect(words).toEqual(["Ship every single week"])
})

test("a line that starts on a pale bar and runs past its end becomes text, and the bar stays whole", async () => {
  const bar = `${plain}<rect x="40" y="52" width="70" height="48" rx="6" fill="rgb(236,244,255)"/>`
  const { picture, runs } = await screenOf(bar, [line("Search engines")], width, height)
  const { layers } = await splitIn(picture, runs, [])
  expect(layers.filter(({ kind }) => kind === "words")).toMatchObject([{ text: "Search engines" }])
  const shapes = layers.filter(({ kind, box }) => kind === "shape" && box.w < 100)
  expect(shapes).toMatchObject([{ box: { x: 40, y: 52, w: 70, h: 48 } }])
  expect(layers.filter(({ kind }) => kind === "picture")).toEqual([])
})

test("a coloured word on the bar keeps its colour", async () => {
  const bar = `${plain}<rect x="40" y="52" width="72" height="48" fill="rgb(220,252,231)"/>`
  const paid = line("Paid", { x: 60, size: 24, baseline: 84, colour: [22, 163, 74] })
  const rest = line("invoice today", { x: 118, size: 24, baseline: 84, colour: [17, 24, 39] })
  const { picture } = await screenOf(bar, [paid, rest], width, height)
  const box = { x: 60, y: 62, w: 220, h: 28 }
  const step = stepIn(picture, box)!
  const level = { ...picture, rgb: Uint8Array.from(picture.rgb) }
  withoutStep(picture, level, box, step)
  const inks = new Set<string>()
  for (let y = 62; y < 90; y += 1)
    for (let x = 60; x < 112; x += 1)
      inks.add([...level.rgb.subarray((y * width + x) * 3, (y * width + x) * 3 + 3)].join())
  expect(inks).toContain("22,163,74")
  expect(inks).toContain("255,255,255")
  expect(inks).not.toContain("220,252,231")
})

test("a line that crosses two grounds is told as a picture of words, not lost as loose shapes", async () => {
  const two = `<rect width="640" height="400" fill="white"/><rect x="0" y="40" width="190" height="200" fill="rgb(40,60,110)"/>`
  const { words, unsure } = await read([line("Straddling title line", { colour: [224, 60, 60] })], [], two)
  expect(words).toEqual([])
  expect(new Set(unsure)).toEqual(new Set(["Straddling title line"]))
  expect(unsure.length).toBeLessThan(4)
})

test("every line of a page much taller than wide is found once, at its own place", async () => {
  const [wide, high] = [800, 5_000]
  const tops = Array.from({ length: 60 }, (_, at) => 20 + at * 82)
  const rgb = new Uint8Array(wide * high * 3).fill(255)
  for (const top of tops)
    for (let y = top; y < top + 24; y += 1) rgb.fill(0, (y * wide + 100) * 3, (y * wide + 500) * 3)
  const boxes = await lineBoxes(
    { rgb, width: wide, height: high },
    {
      letters: [],
      read: () => Promise.reject(new Error("nothing is read here")),
      find: async ({ data, dims }) => {
        const count = dims[2]! * dims[3]!
        return Float32Array.from({ length: count }, (_, at) => (Number(data[at]) < 0 ? 1 : 0))
      },
    },
  )
  expect(boxes.map(({ y, h }) => y + h / 2)).toEqual(tops.map((top) => expect.closeTo(top + 12, -1)))
})
