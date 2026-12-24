import { readFileSync } from "node:fs"
import sharp from "sharp"
import { describe, expect, test } from "vitest"

import { type Plane, planeOf } from "./photo-plane.js"
import { cutByFrame, shadowPicture, shadowUnder } from "./photo-shadow.js"

type Known = {
  readonly left: readonly number[]
  readonly above: readonly number[]
  readonly size: readonly number[]
  readonly orange: readonly number[]
  readonly night: readonly number[]
}

const file = (name: string) => new URL(`./testing/${name}`, import.meta.url)
const known = JSON.parse(readFileSync(file("shadow.json"), "utf8")) as Record<"mug" | "stool" | "wheels", Known>

async function cutOut(name: string): Promise<Plane> {
  const { data, info } = await sharp(readFileSync(file(`${name}.png`)))
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { data: Float32Array.from(data, (value) => value / 255), width: info.width, height: info.height }
}

function trimmed({ data, width, height }: Plane): Plane {
  const rows = Array.from({ length: height }, (_, y) => data.subarray(y * width, (y + 1) * width))
  const solid = (values: Iterable<number>) => [...values].filter((value) => value > 0.5).length > 2
  const ys = rows.flatMap((row, y) => (solid(row) ? [y] : []))
  const xs = Array.from({ length: width }, (_, x) => x).filter((x) => solid(rows.map((row) => row[x]!)))
  const [left, right] = [xs[0]!, xs.at(-1)! + 1]
  const kept = rows.slice(ys[0], ys.at(-1)! + 1).flatMap((row) => [...row.subarray(left, right)])
  return { data: Float32Array.from(kept), width: right - left, height: kept.length / (right - left) }
}

const every = (length: number, from: number, step: number) =>
  Array.from({ length: Math.ceil((length - from) / step) }, (_, at) => from + at * step)

describe.each(["mug", "stool", "wheels"] as const)("the %s", (name) => {
  test.each(["left", "above"] as const)("casts the shadow of the Python reference, lit from the %s", async (side) => {
    const cast = shadowUnder(trimmed(await cutOut(name)), side)
    expect([cast.width, cast.height, cast.padX, cast.padY]).toEqual(known[name].size)
    const found = every(cast.height, 4, 12).flatMap((y) =>
      every(cast.width, 6, 16).map((x) => cast.data[y * cast.width + x]!),
    )
    expect(found).toHaveLength(known[name][side].length)
    for (const [at, value] of known[name][side].entries()) expect(Math.abs(found[at]! - value)).toBeLessThan(0.004)
  })

  test("takes its color from the ground, with a faint pool of light on a dark one", async () => {
    const cast = shadowUnder(trimmed(await cutOut(name)), "left")
    const grounds = { orange: [226, 120, 74], night: [30, 33, 40] } as const
    for (const [ground, [r, g, b]] of Object.entries(grounds) as [keyof typeof grounds, readonly number[]][]) {
      const picture = shadowPicture(cast, [r! / 255, g! / 255, b! / 255], 1)
      const found = every(cast.height, 20, 40).flatMap((y) =>
        every(cast.width, 20, 40).flatMap((x) => {
          const at = (y * cast.width + x) * 4
          return [...picture.data.subarray(at, at + 4)]
        }),
      )
      const wanted = known[name][ground]
      expect(found).toHaveLength(wanted.length)
      for (const [at, value] of wanted.entries())
        if (wanted[at - (at % 4) + 3]! > 2) expect(Math.abs(found[at]! - value)).toBeLessThan(at % 4 === 3 ? 2 : 6)
    }
  })
})

describe("a subject the photo cut off", () => {
  const block = (x0: number, y0: number, x1: number, y1: number) => {
    const plane = planeOf(100, 100)
    for (let y = y0; y < y1; y += 1) plane.data.fill(1, y * 100 + x0, y * 100 + x1)
    return plane
  }

  test("is told from one that stands whole in the picture", () => {
    expect(cutByFrame(block(20, 20, 80, 90))).toBe(false)
    expect(cutByFrame(block(20, 20, 80, 100))).toBe(true)
    expect(cutByFrame(block(0, 20, 80, 90))).toBe(true)
    expect(cutByFrame(block(20, 0, 80, 90))).toBe(false)
  })
})
