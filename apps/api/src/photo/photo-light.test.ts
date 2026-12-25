import { readFileSync } from "node:fs"
import type { PhotoRecipe } from "@airdesign/catalog"
import sharp from "sharp"
import { describe, expect, test } from "vitest"

import { autoLight, byHand, gradesOf, lookMatched } from "./photo-light.js"
import type { Pixels } from "./photo-pixels.js"
import { type Grade, tableOf, tablePoints } from "./photo-tone.js"

type Known = {
  readonly cast: readonly number[]
  readonly black: number
  readonly white: number
  readonly gamma: number
  readonly contrast: number
  readonly pivot: number
  readonly vibrance: number
  readonly table: readonly (readonly number[])[]
  readonly like: {
    readonly cast: readonly number[]
    readonly saturation: number
    readonly curve: readonly [readonly number[], readonly number[]]
    readonly table: readonly (readonly number[])[]
  }
}

const file = (name: string) => new URL(`./testing/${name}`, import.meta.url)
const known = JSON.parse(readFileSync(file("light.json"), "utf8")) as Record<"warm" | "haze" | "product", Known>

async function scene(name: string): Promise<Pixels> {
  const { data, info } = await sharp(readFileSync(file(`${name}.png`)))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { data: new Uint8Array(data), width: info.width, height: info.height }
}

const half = 0.5 / 255

const sampled = [0, 8, 16, 24, 32]
  .flatMap((r) => [4, 16, 28].flatMap((g) => [2, 18, 31].map((b) => [r, g, b] as const)))
  .filter((_, at) => at % 4 === 0)

function near(found: readonly number[], wanted: readonly number[], room: number) {
  expect(found).toHaveLength(wanted.length)
  for (const [at, value] of wanted.entries()) expect(Math.abs(found[at]! - value)).toBeLessThan(room)
}

function sameTable(grade: Grade, wanted: Known["table"], room = 0.002) {
  const table = tableOf([grade])
  for (const [at, [r, g, b]] of sampled.entries()) {
    const from = ((r * tablePoints + g) * tablePoints + b) * 3
    near([...table.slice(from, from + 3)], wanted[at]!, room)
  }
}

describe.each(["warm", "haze", "product"] as const)("the %s scene", (name) => {
  test("gets the light the Python reference gives it", async () => {
    const { grade } = autoLight(await scene(name))
    const wanted = known[name]
    near(grade.cast, wanted.cast, 1e-4)
    for (const key of ["black", "white", "gamma", "contrast", "pivot", "vibrance"] as const)
      expect(Math.abs(grade[key] - wanted[key])).toBeLessThan(5e-4)
    sameTable(grade, wanted.table)
  })

  test("follows another picture as the Python reference does", async () => {
    const grade = lookMatched(await scene(name), await scene(name === "warm" ? "haze" : "warm"))
    const wanted = known[name].like
    near(grade.cast, wanted.cast, 2e-4)
    near(grade.curve!.from, wanted.curve[0], half)
    near(grade.curve!.to, wanted.curve[1], half)
    expect(Math.abs(grade.saturation - wanted.saturation)).toBeLessThan(2 * half)
    sameTable(grade, wanted.table, 4 * half)
  })
})

describe("a part of the automatic light", () => {
  const tableFor = async (recipe: Pick<PhotoRecipe, "light">) =>
    tableOf(gradesOf(recipe, await scene("haze"), undefined))

  test("moves every color in a straight line from the photo through the automatic light", async () => {
    const [none, half, all, more] = await Promise.all([
      tableFor({}),
      tableFor({ light: { auto: 50 } }),
      tableFor({ light: "auto" }),
      tableFor({ light: { auto: 160 } }),
    ])
    for (let at = 0; at < all.length; at += 97) {
      expect(half[at]).toBeCloseTo((none[at]! + all[at]!) / 2, 5)
      expect(more[at]).toBeCloseTo(Math.min(1, Math.max(0, none[at]! + (all[at]! - none[at]!) * 1.6)), 5)
    }
  })

  test("leaves a photo that needs none alone", () => {
    const data = new Uint8Array(256 * 4 * 4)
    for (let at = 0; at < data.length; at += 4) data.set([at / 16, at / 16, at / 16, 255], at)
    const plain = { data, width: 4, height: 256 }
    expect(gradesOf({ light: "auto" }, plain, undefined)).toEqual([])
    expect(gradesOf({ light: { auto: 40 } }, plain, undefined)).toEqual([])
  })

  test("comes before the sliders set by hand", async () => {
    const small = await scene("haze")
    expect(gradesOf({ light: { auto: 100, exposure: 20 } }, small, undefined)).toEqual([
      ...gradesOf({ light: "auto" }, small, undefined),
      byHand({ exposure: 20 }),
    ])
  })
})

describe("the sliders", () => {
  const grey = (table: Float32Array) => {
    const from = (tablePoints ** 3 - 1) / 2
    return [...table.slice(from * 3, from * 3 + 3)] as [number, number, number]
  }

  test("exposure lifts the middle and leaves black and white", () => {
    const table = tableOf([byHand({ exposure: 60 })])
    expect(grey(table)[0]).toBeGreaterThan(0.55)
    near([...table.slice(0, 3), ...table.slice(-3)], [0, 0, 0, 1, 1, 1], 1e-3)
  })

  test("warmth moves grey toward orange, and less than 0 toward blue", () => {
    const [r, , b] = grey(tableOf([byHand({ warmth: 100 })]))
    expect(r - b).toBeGreaterThan(0.05)
    const cool = grey(tableOf([byHand({ warmth: -100 })]))
    expect(cool[2] - cool[0]).toBeGreaterThan(0.05)
  })

  test("the least saturation gives a grey picture", () => {
    const table = tableOf([byHand({ saturation: -100 })])
    for (let at = 0; at < table.length; at += 300)
      near([table[at + 1]!, table[at + 2]!], [table[at]!, table[at]!], 2e-3)
  })

  test("contrast spreads light from dark", () => {
    const spread = (contrast: number) => {
      const table = tableOf([byHand({ contrast })])
      const at = (level: number) => table[((level * tablePoints + level) * tablePoints + level) * 3]!
      return at(24) - at(10)
    }
    expect(spread(80)).toBeGreaterThan(spread(0) + 0.04)
    expect(spread(-80)).toBeLessThan(spread(0) - 0.04)
  })
})
