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

test("a circle, a card and a button cut by the edge of the screen come back whole", async () => {
  const { layers } = await split(
    `<rect width="640" height="400" fill="rgb(240,242,246)"/>
    <circle cx="20" cy="120" r="70" fill="rgb(74,108,247)"/>
    <circle cx="560" cy="20" r="50" fill="rgb(31,157,97)"/>
    <rect x="200" y="300" width="240" height="180" rx="16" fill="white"/>
    <rect x="560" y="180" width="160" height="44" rx="22" fill="rgb(34,34,34)"/>`,
    [],
  )
  const shapes = layers.filter((layer): layer is ShapeLayer => layer.kind === "shape")
  const cornered = (box: object) =>
    shapes.find((each) => expect.objectContaining(near(box, 0)).asymmetricMatch(each.box))
  expect(cornered({ x: -50, y: 50, w: 140, h: 140 })?.radius[0]).toBeCloseTo(70, -0.5)
  expect(cornered({ x: 510, y: -30, w: 100, h: 100 })?.radius[0]).toBeCloseTo(50, -0.5)
  expect(cornered({ x: 200, y: 300, w: 240 })!.box.h).toBeGreaterThan(110)
  expect(cornered({ x: 560, y: 180, h: 44 })!.box.w).toBeGreaterThan(95)
  expect(layers.filter(({ kind }) => kind === "picture")).toEqual([])
})

test("a card that ends at the edge of the screen with square corners stays inside it", async () => {
  const { layers } = await split(
    `<rect width="640" height="400" fill="rgb(240,242,246)"/><rect x="0" y="80" width="180" height="320" fill="white"/>`,
    [],
  )
  expect(layers.filter(({ box }) => box.x < 0 || box.y < 0 || box.y + box.h > height)).toEqual([])
  expect(layers.find(({ box }) => box.w === 180)?.box).toEqual({ x: 0, y: 80, w: 180, h: 320 })
})

const blankWith = (shapes: string) =>
  split(`<rect width="640" height="400" fill="rgb(240,242,246)"/>${shapes}`, []).then(({ layers }) => layers)

test("a bar that is part full comes back as a whole track with the full part on it", async () => {
  const layers = await blankWith(
    `<rect x="60" y="100" width="400" height="40" rx="20" fill="rgb(210,216,228)"/>
    <rect x="60" y="100" width="150" height="40" rx="20" fill="rgb(74,108,247)"/>
    <rect x="60" y="200" width="400" height="40" rx="10" fill="rgb(210,216,228)"/>
    <rect x="160" y="200" width="150" height="40" rx="10" fill="rgb(255,143,163)"/>`,
  )
  const [first, second] = [100, 200].map((top) => layers.filter(({ box }) => Math.abs(box.y - top) <= 1))
  expect(first).toMatchObject([
    { kind: "shape", box: { x: 60, y: 100, w: 400, h: 40 }, fill: { rgb: [210, 216, 228] } },
    { kind: "shape", box: { x: 60, y: 100, w: 150, h: 40 }, fill: { rgb: [74, 108, 247] } },
  ])
  expect(second).toMatchObject([
    { kind: "shape", box: { x: 60, y: 200, w: 400, h: 40 }, fill: { rgb: [210, 216, 228] } },
    { kind: "shape", box: { x: 160, y: 200, w: 150, h: 40 }, fill: { rgb: [255, 143, 163] } },
  ])
  expect(first![1]!.parent).toBe(first![0]!.id)
  expect(layers).toHaveLength(5)
})

test("a round table with seats close around it comes back round", async () => {
  const seats = [0, 60, 120, 180, 240, 300].map((turn) => {
    const [x, y] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
    return `<circle cx="${String(320 + 125 * x)}" cy="${String(200 + 125 * y)}" r="30" fill="white"/>`
  })
  const layers = await blankWith(`<circle cx="320" cy="200" r="80" fill="rgb(230,210,180)"/>${seats.join("")}`)
  const table = layers.find((layer) => layer.kind === "shape" && layer.box.w > 150 && layer.box.w < 200)
  expect(table).toMatchObject({ box: { x: 240, y: 120, w: 160, h: 160 }, radius: [80, 80, 80, 80] })
  expect(layers.filter(({ kind }) => kind === "picture")).toEqual([])
})

test("a circle in the corner of the screen doesn't stop the reading", async () => {
  const layers = await blankWith(`<circle cx="640" cy="400" r="45" fill="rgb(74,108,247)"/>`)
  expect(layers.some(({ box }) => Math.abs(box.x - 595) <= 2 && Math.abs(box.y - 355) <= 2)).toBe(true)
})

test("a bar with small corners on top and square ones below stays that way", async () => {
  const layers = await blankWith(
    `<path d="M20 400V48a8 8 0 0 1 8-8H612a8 8 0 0 1 8 8V400Z" fill="rgb(8,9,9)"/>
    <rect x="20" y="104" width="600" height="1" fill="rgb(29,30,31)"/>`,
  )
  const bar = layers.find((layer) => layer.kind === "shape" && layer.box.y === 40)
  expect(bar?.kind === "shape" && bar.radius.map(Math.round)).toEqual([8, 8, 0, 0])
})

test("a round card on a square mat comes back as two shapes", async () => {
  const layers = await blankWith(
    `<rect x="100" y="60" width="400" height="240" fill="rgb(205,210,220)"/>
    <rect x="108" y="68" width="384" height="224" rx="14" fill="rgb(8,9,9)"/>`,
  )
  const shapes = layers.filter((layer): layer is ShapeLayer => layer.kind === "shape" && layer.box.w < 600)
  expect(shapes).toMatchObject([
    { box: { x: 100, y: 60, w: 400, h: 240 }, radius: [0, 0, 0, 0], edge: null },
    { box: { x: 108, y: 68, w: 384, h: 224 }, edge: null },
  ])
  expect(shapes[1]!.radius.map(Math.round)).toEqual([14, 14, 14, 14])
  expect(layers).toHaveLength(3)
})

test("a white card on a light mat, and a field with a thick border, are never lost", async () => {
  const { layers } = await split(
    `<rect width="640" height="400" fill="white"/>
    <rect x="60" y="40" width="300" height="160" fill="rgb(229,231,235)"/>
    <rect x="68" y="48" width="284" height="144" rx="14" fill="white"/>
    <rect x="61.5" y="261.5" width="237" height="57" rx="4" fill="white" stroke="rgb(31,41,55)" stroke-width="3"/>`,
    [],
  )
  const shapes = layers.filter((layer) => layer.kind === "shape" && layer.box.w < 600)
  expect(shapes.some(({ box }) => box.w >= 284 && box.h >= 144)).toBe(true)
  expect(shapes).toContainEqual(
    expect.objectContaining({ box: { x: 60, y: 260, w: 240, h: 60 }, edge: expect.objectContaining({ thick: 3 }) }),
  )
  expect(layers.filter(({ kind }) => kind === "picture")).toEqual([])
})

test("a drawing stays whole, and what only stands near it is not glued to it", async () => {
  const face = `<ellipse cx="400" cy="230" rx="90" ry="76" fill="rgb(174,180,188)"/>`
  const { layers } = await split(
    `<rect width="640" height="400" fill="rgb(255,213,74)"/>
    <circle cx="330" cy="160" r="46" fill="rgb(154,160,168)"/><circle cx="470" cy="150" r="46" fill="rgb(154,160,168)"/>
    <path d="M330 290 q70 -40 140 0 l20 80 h-180 z" fill="rgb(154,160,168)"/>${face}
    <rect x="382" y="216" width="38" height="56" rx="19" fill="rgb(46,42,42)"/>
    <ellipse cx="346" cy="252" rx="16" ry="9" fill="rgb(216,166,162)"/>
    <ellipse cx="454" cy="252" rx="16" ry="9" fill="rgb(216,166,162)"/>
    <path d="M250 30 l60 40 l-20 40 l-70 -30 z" fill="rgb(255,160,30)"/>`,
    [],
  )
  expect(layers.filter(({ kind }) => kind === "shape").map(({ box }) => box)).toEqual([{ x: 0, y: 0, w: 640, h: 400 }])
  const drawings = layers.filter((layer) => layer.kind === "picture").toSorted((a, b) => a.box.w - b.box.w)
  expect(drawings.map(({ box }) => box)).toEqual([
    { x: 219, y: 29, w: 92, h: 82 },
    { x: 283, y: 103, w: 234, h: 268 },
  ])
})
