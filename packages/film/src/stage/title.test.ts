import { expect, it } from "vitest"
import type { Shot } from "../film.js"
import { stepBack } from "../pose/eye.js"
import { geist } from "../testing/geist.js"
import { sampleActor, sampleShot } from "../testing/sample-film.js"
import { titleOf } from "./title.js"

const letters = await geist()
const shoe = { wide: 1.6, high: 0.8, deep: 0.5 }
const word = (changes: Partial<Shot["word"]>) =>
  sampleShot({ floor: true, word: { text: "AIR", place: "behind", size: 0.9, ink: "white", ...changes } })
const wide = ({ letters: placed, cap }: NonNullable<ReturnType<typeof titleOf>>) =>
  (Math.max(...placed.map(({ x, glyph }) => x + glyph.wide)) - Math.min(...placed.map(({ x }) => x))) * cap

it("says nothing without words, or for words in front", () => {
  expect(titleOf(word({ text: " " }), letters, shoe, 16 / 9, 4)).toBeNull()
  expect(titleOf(word({ place: "front" }), letters, shoe, 16 / 9, 4)).toBeNull()
})

it("stands words behind the product, on the floor and in the middle", () => {
  const title = titleOf(word({}), letters, shoe, 16 / 9, 4)!
  expect(title.lies).toBe(false)
  expect(title.at.y).toBeCloseTo(0)
  expect(title.at.z).toBeLessThan(0)
  const [first, last] = [title.letters[0]!, title.letters.at(-1)!]
  expect(first.x).toBeCloseTo(-(last.x + last.glyph.wide))
})

it("lifts words with tails so that they stand on the floor", () => {
  expect(titleOf(word({ text: "gap" }), letters, shoe, 16 / 9, 4)!.at.y).toBeGreaterThan(0.02)
})

it("gives the product a letter's place, and keeps the letters clear of it", () => {
  const { thing, letters: placed, cap } = titleOf(word({ text: "C_B" }), letters, shoe, 16 / 9, 4)!
  const [left, right] = placed
  const half = (shoe.wide * thing!.size) / 2 / cap
  const middle = thing!.at.x / cap
  expect(left!.x + left!.glyph.wide).toBeLessThan(middle - half)
  expect(right!.x).toBeGreaterThan(middle + half)
  expect(thing!.size * shoe.high).toBeCloseTo(cap * 1.1)
})

it("keeps the words as wide in a tall picture as they were asked", () => {
  const share = (ratio: number) => wide(titleOf(word({ size: 0.5, text: "LONG WORD" }), letters, null, ratio, 4)!)
  expect(share(9 / 16)).toBeGreaterThan(0)
  expect(share(9 / 16)).toBeLessThanOrEqual(share(16 / 9) * 1.01)
})

it("lays words down in front of a product that stands still, and behind one that turns", () => {
  const above = { az: 0, el: 40, far: 5, mm: 50, x: 0, y: 0.2, roll: 0 }
  const laid = (how: "still" | "spin") => {
    const lead = sampleActor({ move: { how, amount: 1, every: 1 } })
    const shot = {
      ...word({ place: "floor" }),
      actors: [lead],
      camera: { from: above, to: above, ease: "even" },
    } as const
    return titleOf(shot, letters, shoe, 16 / 9, 4)!
  }
  const [still, spun] = [laid("still"), laid("spin")]
  for (const title of [still, spun]) {
    expect(title.lies).toBe(true)
    expect(title.at.y).toBeLessThan(0.01)
  }
  expect(still.at.z).toBeGreaterThan(shoe.deep / 2)
  expect(spun.at.z).toBeLessThan(-shoe.wide / 2)
})

it("paints words flat on the wall, with the product standing in front of its gap", () => {
  const { deep, thing, at } = titleOf(word({ make: "painted", text: "C_B" }), letters, shoe, 16 / 9, 4)!
  expect(deep).toBeLessThan(0.1)
  expect(at.length()).toBeGreaterThan(2)
  expect(thing!.at.y).toBe(0)
})

it.each([
  { product: "a wide one", thing: { wide: 2, high: 0.8, deep: 0.5 }, floor: true },
  { product: "a very wide one", thing: { wide: 2, high: 0.45, deep: 0.45 }, floor: true },
  { product: "a wide one in the air", thing: { wide: 2, high: 0.8, deep: 0.5 }, floor: false },
  { product: "a tall one", thing: { wide: 0.4, high: 1.25, deep: 0.4 }, floor: true },
])("leaves a painted letter's place wide enough for $product", ({ thing: product, floor }) => {
  const eye = { az: 0, el: 8, far: 5, mm: 50, x: 0, y: 0.6, roll: 0 }
  const shot = {
    ...word({ make: "painted", text: "GR_ND" }),
    floor,
    camera: { from: eye, to: eye, ease: "even" },
  } as const
  for (const ratio of [16 / 9, 1, 9 / 16]) {
    const { thing, at, cap, letters: placed } = titleOf(shot, letters, product, ratio, 4)!
    const distance = stepBack(shot, ratio) * eye.far * Math.cos((eye.el * Math.PI) / 180)
    const front = distance - thing!.at.z - (product.deep * thing!.size) / 2
    const seen = ((product.wide * thing!.size) / 2 / front) * (distance - at.z)
    expect(placed[1]!.x * cap + placed[1]!.glyph.wide * cap).toBeLessThan(
      (thing!.at.x / front) * (distance - at.z) - seen,
    )
    expect(placed[2]!.x * cap).toBeGreaterThan((thing!.at.x / front) * (distance - at.z) + seen)
    expect(thing!.size * product.high).toBeGreaterThan(cap * 0.2)
    expect(cap).toBeGreaterThan(0.1)
  }
})

it("brings painted words clear of a round backdrop", () => {
  const round = { ...word({ make: "painted" }) }
  const camera = { ...round.camera, from: { ...round.camera.from, az: -80 }, to: { ...round.camera.to, az: 80 } }
  const { at, cap, letters: placed } = titleOf({ ...round, camera }, letters, shoe, 16 / 9, 6)!
  for (const { x, glyph } of placed)
    for (const side of [x, x + glyph.wide]) expect(Math.hypot(at.z, side * cap)).toBeLessThan(6)
})
