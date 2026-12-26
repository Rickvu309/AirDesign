import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import sharp from "sharp"
import { expect, onTestFinished, test, type TestContext } from "vitest"

import { modelOf, type PhotoAsk } from "./photo-wire.ts"
import { PhotoWorker } from "./photo-worker.ts"
import { screenOf } from "./testing/screen.ts"

const models = process.env.PHOTO_MODELS
const named = JSON.parse(readFileSync(new URL("../models.json", import.meta.url), "utf8")) as readonly {
  file: string
}[]

const pictureModel = /^(birefnet|ben2|lucida|lama)\./
const wordFile = /^(words|face)-/

const ball = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700">
    <defs><radialGradient id="g" cx=".35" cy=".3"><stop offset="0" stop-color="rgb(255,176,160)"/><stop offset="1" stop-color="rgb(160,24,16)"/></radialGradient></defs>
    <rect width="900" height="700" fill="rgb(143,163,181)"/><circle cx="450" cy="350" r="180" fill="url(#g)"/>
  </svg>`,
)

const road = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1200">
    <defs>
      <linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="rgb(70,130,205)"/><stop offset="1" stop-color="rgb(205,224,240)"/></linearGradient>
      <linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="rgb(150,148,144)"/><stop offset="1" stop-color="rgb(92,90,88)"/></linearGradient>
      <filter id="n"><feTurbulence baseFrequency=".4" numOctaves="3"/><feColorMatrix values="0 0 0 0 .3 0 0 0 0 .3 0 0 0 0 .3 .5 0 0 0 0"/></filter>
    </defs>
    <rect width="1800" height="600" fill="url(#s)"/><rect y="600" width="1800" height="600" fill="url(#g)"/>
    <path d="M0 150 L700 520 L700 620 L0 900Z" fill="rgb(176,120,88)"/><path d="M1800 150 L1100 520 L1100 620 L1800 900Z" fill="rgb(196,176,140)"/>
    <path d="M890 640 L910 640 L940 760 L860 760Z M840 830 L960 830 L1020 1200 L780 1200Z" fill="rgb(235,235,230)"/>
    <rect y="600" width="1800" height="600" filter="url(#n)" opacity=".5"/>
  </svg>`,
)

const answered = async (ask: PhotoAsk, skip: TestContext["skip"]) => {
  const files = named
    .map(({ file }) => file)
    .filter((file) => {
      if (ask.op === "split") return wordFile.test(file)
      return ask.op === "place" ? !pictureModel.test(file) && !wordFile.test(file) : file.startsWith(`${modelOf(ask)}.`)
    })
  if (models === undefined || !files.every((file) => existsSync(path.join(models, file))))
    return skip(`PHOTO_MODELS names no folder with ${files.join(" and ")}, too large for git`)
  const worker = new PhotoWorker({ models, threads: 2, idleMs: 60_000, jobMs: 170_000 })
  onTestFinished(() => worker.stop())
  return worker.ask(ask, new AbortController().signal)
}

const pixels = async (ask: PhotoAsk, skip: TestContext["skip"]) => {
  const done = await answered(ask, skip)
  if (!("png" in done)) throw new Error(JSON.stringify(done))
  const { data, info } = await sharp(done.png).raw().toBuffer({ resolveWithObject: true })
  return (x: number, y: number) => [
    ...data.subarray((y * info.width + x) * info.channels, (y * info.width + x + 1) * info.channels),
  ]
}

test.for(["auto", "hair", "glass"] as const)(
  "the %s model cuts a ball from its ground",
  { timeout: 180_000 },
  async (subject, { skip }) => {
    const image = await sharp(ball).png().toBuffer()
    const at = await pixels({ op: "cut-out", subject, image }, skip)
    expect(at(450, 350)[3]).toBeGreaterThan(240)
    expect(at(60, 60)[3]).toBeLessThan(10)
  },
)

test("the erase model takes a ball off its ground", { timeout: 180_000 }, async ({ skip }) => {
  const image = await sharp(ball).png().toBuffer()
  const mask = await sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700"><rect width="900" height="700"/><circle cx="450" cy="350" r="190" fill="white"/></svg>',
    ),
  )
    .png()
    .toBuffer()
  const at = await pixels({ op: "erase", image, mask }, skip)
  const [red, green, blue] = at(450, 350)
  expect(Math.abs(red! - 143)).toBeLessThan(12)
  expect(Math.abs(green! - 163)).toBeLessThan(12)
  expect(Math.abs(blue! - 181)).toBeLessThan(12)
})

test("the place models find the road, its level and a spot on it", { timeout: 180_000 }, async ({ skip }) => {
  const image = await sharp(road).png().toBuffer()
  const thing = { wide: 0.8, tall: 1.8, deep: 0.6, table: false }
  const done = await answered({ op: "place", image, thing, size: "monument", move: "still", ratio: 1.778 }, skip)
  if (!("placed" in done) || !done.placed.works) throw new Error(JSON.stringify(done))
  const { spot, up } = done.placed.props
  const [x, y, z] = String(spot).split(" ").map(Number)
  expect(Math.abs(x!)).toBeLessThan(-z! * 0.4)
  expect(Math.abs(y! + 1.5)).toBeLessThan(1)
  expect(z!).toBeLessThan(-2)
  expect(Number(String(up).split(" ")[1])).toBeGreaterThan(0.97)
})

test("the word models read a screen, and give back its words as text", { timeout: 180_000 }, async ({ skip }) => {
  const lines = ["Monthly revenue", "Send invoice", "Thưởng thức"].map((text, at) => ({
    text,
    x: 60,
    baseline: 100 + at * 80,
    size: 28,
    weight: 600 as const,
    colour: [24, 28, 40] as const,
  }))
  const { picture } = await screenOf('<rect width="640" height="400" fill="white"/>', lines, 640, 400)
  const image = await sharp(picture.rgb, { raw: { width: 640, height: 400, channels: 3 } })
    .png()
    .toBuffer()
  const done = await answered({ op: "split", image, words: ["Thưởng thức"] }, skip)
  if (!("split" in done)) throw new Error(JSON.stringify(done))
  const words = done.split.layers.flatMap((layer) => (layer.kind === "words" ? [layer.text] : []))
  expect(words).toEqual(lines.map(({ text }) => text))
})
