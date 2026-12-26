import { sheetBytes } from "@airdesign/catalog"
import sharp from "sharp"
import { afterAll, describe, expect, it } from "vitest"

import { pictureLimits, ServerPictures } from "./server-pictures.js"

const painters: ServerPictures[] = []
function painter() {
  const made = new ServerPictures(pictureLimits)
  painters.push(made)
  return made
}

afterAll(async () => {
  await Promise.all(painters.map((each) => each.close()))
})

async function pixels(shot: unknown) {
  if (typeof shot !== "string") throw new Error(`no picture: ${JSON.stringify(shot)}`)
  const image = sharp(Buffer.from(shot, "base64"))
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true })
  return { info, data, format: (await image.metadata()).format }
}

describe("the server lays a deck's slides on a contact sheet", () => {
  const colours = [
    { r: 220, g: 40, b: 40 },
    { r: 40, g: 180, b: 60 },
    { r: 40, g: 80, b: 220 },
    { r: 230, g: 200, b: 40 },
    { r: 200, g: 40, b: 200 },
    { r: 40, g: 200, b: 210 },
    { r: 240, g: 140, b: 30 },
  ]
  const solid = async (background: (typeof colours)[number]) =>
    (
      await sharp({ create: { width: 1280, height: 720, channels: 3, background } })
        .jpeg()
        .toBuffer()
    ).toString("base64")
  const sheetOf = async (bytes: number) =>
    painter().sheet({
      account: "one@example.com",
      size: { w: 1920, h: 1080 },
      tiles: [
        ...(await Promise.all(colours.map(async (colour, at) => ({ number: at + 1, data: await solid(colour) })))),
        { number: 8 },
      ],
      bytes,
    })

  it("lays seven slides and one with no screenshot in five numbered columns, each slide in its own cell", async () => {
    const { info, data, format } = await pixels(await sheetOf(sheetBytes))
    expect(format).toBe("jpeg")
    expect([info.width, info.height]).toEqual([24 + 5 * (400 + 24), 24 + 2 * (36 + 225 + 24)])
    const at = (x: number, y: number) => {
      const from = (y * info.width + x) * info.channels
      return { r: data[from]!, g: data[from + 1]!, b: data[from + 2]! }
    }
    const near = (left: (typeof colours)[number], right: (typeof colours)[number]) =>
      Math.abs(left.r - right.r) + Math.abs(left.g - right.g) + Math.abs(left.b - right.b) < 30
    const cell = (index: number) => ({ x: 24 + (index % 5) * 424, y: 24 + Math.floor(index / 5) * 285 })
    const centre = (index: number) => at(cell(index).x + 200, cell(index).y + 36 + 112)
    for (const [index, colour] of colours.entries())
      expect(near(centre(index), colour), `slide ${String(index + 1)}`).toBe(true)
    expect(colours.some((colour) => near(centre(7), colour))).toBe(false)
    let ink = 0
    for (let x = cell(7).x; x < cell(7).x + 60; x += 1)
      for (let y = cell(7).y; y < cell(7).y + 36; y += 1) if (at(x, y).r < 150) ink += 1
    expect(ink).toBeGreaterThan(20)
  }, 30_000)

  it("fits nine large photos full of detail in the bytes of one picture", async () => {
    const detail = await sharp({
      create: {
        width: 1200,
        height: 1200,
        channels: 3,
        background: colours[0]!,
        noise: { type: "gaussian", mean: 128, sigma: 40 },
      },
    })
      .blur(1.5)
      .jpeg()
      .toBuffer()
    const tiles = Array.from({ length: 9 }, (_, at) => ({ number: at + 1, data: detail.toString("base64") }))
    const made = await painter().sheet({
      account: "one@example.com",
      size: { w: 1, h: 1 },
      tiles,
      bytes: sheetBytes,
      large: true,
    })
    expect((await pixels(made)).info.width).toBeGreaterThan(1_000)
  }, 30_000)

  it("gives back no sheet when it cannot fit the bytes it was given", async () => {
    expect(await sheetOf(2_000)).toBeUndefined()
  }, 30_000)
})
