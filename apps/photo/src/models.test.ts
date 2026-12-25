import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import sharp from "sharp"
import { expect, onTestFinished, test, type TestContext } from "vitest"

import { modelOf, type PhotoAsk } from "./photo-wire.ts"
import { PhotoWorker } from "./photo-worker.ts"

const models = process.env.PHOTO_MODELS
const named = JSON.parse(readFileSync(new URL("../models.json", import.meta.url), "utf8")) as readonly {
  file: string
}[]

const ball = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700">
    <defs><radialGradient id="g" cx=".35" cy=".3"><stop offset="0" stop-color="rgb(255,176,160)"/><stop offset="1" stop-color="rgb(160,24,16)"/></radialGradient></defs>
    <rect width="900" height="700" fill="rgb(143,163,181)"/><circle cx="450" cy="350" r="180" fill="url(#g)"/>
  </svg>`,
)

const pixels = async (ask: PhotoAsk, skip: TestContext["skip"]) => {
  const files = named.map(({ file }) => file).filter((file) => file.startsWith(`${modelOf(ask)}.`))
  if (models === undefined || !files.every((file) => existsSync(path.join(models, file))))
    return skip(`PHOTO_MODELS names no folder with ${files.join(" and ")}, too large for git`)
  const worker = new PhotoWorker({ models, threads: 2, idleMs: 60_000, jobMs: 170_000 })
  onTestFinished(() => worker.stop())
  const done = await worker.ask(ask, new AbortController().signal)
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
