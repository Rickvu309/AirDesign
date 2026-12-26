import { expect, test } from "vitest"

import { splitIn } from "./split/answer.ts"
import type { Rgb } from "./split/kinds.ts"
import type { Layer, ShapeLayer } from "./split/layers.ts"
import { sheetsOf } from "./split/sheets.ts"
import { screenOf, type Written } from "./testing/screen.ts"

const [width, height] = [640, 400]
const [ink, white]: Rgb[] = [
  [24, 28, 40],
  [255, 255, 255],
]
const card = `<rect width="640" height="400" fill="rgb(240,242,246)"/>
  <rect x="40.5" y="40.5" width="319" height="199" rx="15.5" fill="white" stroke="rgb(214,218,226)"/>
  <rect x="64" y="172" width="140" height="44" rx="10" fill="rgb(30,90,220)"/>`
const title: Written = { text: "Monthly revenue", x: 64, baseline: 84, size: 24, weight: 600, colour: ink! }
const amount: Written = {
  text: "Better than any other month before",
  x: 64,
  baseline: 120,
  size: 14,
  weight: 400,
  colour: ink!,
}
const pay: Written = { text: "Send invoice", x: 82, baseline: 199, size: 16, weight: 600, colour: white! }

const split = async (shapes: string, lines: readonly Written[], said: readonly string[] = []) => {
  const { picture, runs } = await screenOf(shapes, lines, width, height)
  return splitIn(picture, runs, said)
}
const parentOf = (layers: readonly Layer[], { parent }: Layer) => layers.find(({ id }) => id === parent)
const near = (box: object, by: number) =>
  Object.fromEntries(Object.entries(box).map(([side, value]) => [side, expect.closeTo(value as number, by)]))

test("a card, its button and its words come back as layers inside each other, in the right font", async () => {
  const { layers } = await split(card, [title, amount, pay])
  const shapes = layers.filter((layer): layer is ShapeLayer => layer.kind === "shape")
  const own = shapes.find(({ role }) => role === "card")!
  const button = shapes.find(({ role }) => role === "button")!
  expect(own).toMatchObject({
    box: near({ x: 40, y: 40, w: 320, h: 200 }, 0),
    fill: { kind: "flat", rgb: white },
    edge: { rgb: [214, 218, 226], dashed: false },
  })
  expect(own.radius.every((each) => Math.abs(each - 16) <= 1)).toBe(true)
  expect(button).toMatchObject({ box: near({ x: 64, y: 172, w: 140, h: 44 }, 0), fill: { rgb: [30, 90, 220] } })
  expect(parentOf(layers, button)).toBe(own)
  const words = layers.filter((layer) => layer.kind === "words")
  expect(words.map(({ text, family, weight }) => [text, family, weight]).toSorted()).toEqual([
    ["Better than any other month before", "Geist", 400],
    ["Monthly revenue", "Geist", 600],
    ["Send invoice", "Geist", 600],
  ])
  for (const each of words) {
    const drawn = [title, amount, pay].find(({ text }) => text === each.text)!
    expect(Math.abs(each.size / drawn.size - 1)).toBeLessThan(0.03)
    expect(each.baseline).toBeCloseTo(drawn.baseline, 0)
    expect(parentOf(layers, each)).toBe(each.text === "Send invoice" ? button : own)
  }
  expect(layers.filter((layer) => layer.kind === "picture")).toEqual([])
})

const booking: Written = {
  text: "Thưởng thức truyền thống",
  read: "Thng thc truyn thng",
  x: 64,
  baseline: 84,
  size: 24,
  weight: 600,
  colour: ink!,
}

test("words that the reader is unsure of stay a sharp picture and say so", async () => {
  const { layers } = await split(card, [{ ...booking, sure: 0.8 }, amount])
  expect(layers.find((layer) => layer.kind === "words")).toMatchObject({ text: "Better than any other month before" })
  expect(layers.find((layer) => layer.kind === "picture")).toMatchObject({ role: "words", unsure: true })
})

test("words given with the picture replace what the reader got wrong", async () => {
  const { layers } = await split(card, [{ ...booking, sure: 0.8 }, amount], ["Thưởng thức truyền thống", "Đổi giờ"])
  const words = layers.filter((layer) => layer.kind === "words")
  expect(words.map(({ text }) => text).toSorted()).toEqual([
    "Better than any other month before",
    "Thưởng thức truyền thống",
  ])
  expect(layers.some((layer) => layer.kind === "picture")).toBe(false)
})

test("a drawing that is no plain shape is cut out, and every cut-out has its own place on one sheet", async () => {
  const star = (x: number, colour: string) =>
    `<path transform="translate(${String(x)} 60)" d="M24 0 L31 17 L48 18 L35 30 L39 48 L24 38 L9 48 L13 30 L0 18 L17 17Z" fill="${colour}"/>`
  const { layers } = await split(
    `<rect width="640" height="400" fill="white"/>${star(80, "rgb(220,60,40)")}${star(300, "rgb(40,120,60)")}`,
    [],
  )
  const pictures = layers.filter((layer) => layer.kind === "picture").toSorted((a, b) => a.box.x - b.box.x)
  expect(pictures.map(({ box }) => box)).toEqual([
    near({ x: 80, y: 60, w: 48, h: 48 }, -1),
    near({ x: 300, y: 60, w: 48, h: 48 }, -1),
  ])
  const { sheets, of } = sheetsOf(layers)
  expect(sheets).toHaveLength(1)
  const [{ rgba, width: wide, height: high }] = sheets as [(typeof sheets)[0]]
  const middles = pictures.map((layer) => {
    const { crop } = of.get(layer)!
    const [x, y] = [Math.round((crop.x + crop.w / 2) * wide), Math.round((crop.y + crop.h / 2) * high)]
    return [...rgba.subarray((y * wide + x) * 4, (y * wide + x) * 4 + 4)]
  })
  expect(middles).toEqual([
    [220, 60, 40, 255],
    [40, 120, 60, 255],
  ])
})

test("a large screenshot is answered in its own pixels", async () => {
  const lines = [title, amount, pay].map((line) => ({
    ...line,
    x: line.x * 4,
    baseline: line.baseline * 4,
    size: line.size * 4,
  }))
  const { picture, runs } = await screenOf(`<g transform="scale(4)">${card}</g>`, lines, width * 4, height * 4)
  const { layers, ...size } = await splitIn(picture, runs, [])
  expect(size).toEqual({ width: 2560, height: 1600, clear: false })
  expect(layers.find((layer) => layer.kind === "shape" && layer.role === "button")?.box).toEqual(
    near({ x: 256, y: 688, w: 560, h: 176 }, -1),
  )
  const words = layers.find((layer) => layer.kind === "words" && layer.text === "Monthly revenue")
  expect(words).toMatchObject({ size: expect.closeTo(96, -1), baseline: expect.closeTo(336, 0) })
})

test("words cut out on their own keep their place and no page behind them", async () => {
  const { picture } = await screenOf(
    `<rect width="260" height="60" fill="white"/>`,
    [{ ...title, x: 20, baseline: 40 }],
    260,
    60,
  )
  const { runs } = await screenOf("", [{ ...title, x: 28, baseline: 48 }], 276, 76)
  const opacity = new Uint8Array(260 * 60)
  for (let at = 0; at < opacity.length; at += 1) opacity[at] = 255 - picture.rgb[at * 3]!
  const { rgb } = picture
  const { clear, layers } = await splitIn({ width: 260, height: 60, rgb, opacity }, runs, ["Monthly revenue"])
  expect(clear).toBe(true)
  expect(layers.filter((layer) => layer.kind === "words")).toMatchObject([{ text: "Monthly revenue" }])
})
