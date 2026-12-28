import { expect, test } from "vitest"

import { splitIn } from "./split/answer.ts"
import { screenOf, type Written } from "./testing/screen.ts"

const [width, height] = [640, 400]
const page = `<rect width="640" height="400" fill="white"/>`

const split = async (shapes: string, lines: readonly Written[] = []) => {
  const { picture, runs } = await screenOf(page + shapes, lines, width, height)
  return (await splitIn(picture, runs, [])).layers
}

const canvas = `<rect x="120" y="50" width="380" height="350" fill="rgb(245,245,242)"/><rect x="150" y="80" width="320" height="230" fill="white"/>`
const dialog = `<defs><filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter></defs>
  <rect x="220" y="250" width="180" height="90" fill="rgb(120,120,120)" filter="url(#soft)"/><rect x="220" y="240" width="180" height="90" fill="rgb(30,90,220)"/>`

test.each([
  ["", canvas],
  [", also where a dialog throws its shadow on it", canvas + dialog],
])("a pale canvas between a white side and a white slide keeps its colour%s", async (_, shapes) => {
  const layers = await split(shapes)
  expect(layers).toContainEqual(
    expect.objectContaining({ kind: "shape", fill: { kind: "flat", rgb: [245, 245, 242] }, parent: 0 }),
  )
})

const clouds = Array.from({ length: 60 * 40 }, (_, at) => {
  const [x, y] = [at % 60, Math.floor(at / 60)]
  const light = 90 + ((Math.imul(at + 1, 2_654_435_761) >>> 24) % 80)
  return `<rect x="${String(100 + x * 5)}" y="${String(60 + y * 5)}" width="5" height="5" fill="rgb(${String(light)},${String(light + 20)},${String(light + 60)})"/>`
}).join("")

test("a button on a photo stands in front of it, and so do its words", async () => {
  const join: Written = { text: "Join", x: 140, baseline: 219, size: 16, weight: 600, colour: [255, 255, 255] }
  const layers = await split(`${clouds}<rect x="120" y="195" width="80" height="36" rx="8" fill="rgb(200,30,60)"/>`, [
    join,
  ])
  const photo = layers.findIndex((layer) => layer.kind === "picture" && layer.role === "photo")
  const words = layers.find(({ kind }) => kind === "words")!
  expect(photo).toBeGreaterThan(0)
  expect(layers.findIndex(({ id }) => id === words.parent)).toBeGreaterThan(photo)
  expect(layers.find(({ id }) => id === words.parent)).toMatchObject({ shade: null })
})

test("a dark and a blue icon that share a pale ground each keep their own colour", async () => {
  const ground = `<path d="M40 40H560L480 190L600 340H60L130 200Z" fill="rgb(241,241,238)"/>`
  const icons = `<path d="M240 170L262 181L240 192Z" fill="rgb(30,30,30)"/><path d="M340 165L375 183L340 200Z" fill="rgb(10,90,250)"/>`
  const layers = await split(ground + icons)
  const colours = layers.flatMap((layer) => {
    if (layer.kind !== "picture") return []
    return Array.from({ length: layer.rgba.length / 4 }, (_, at) => [...layer.rgba.subarray(at * 4, at * 4 + 4)].join())
  })
  expect(colours).toContain("30,30,30,255")
  expect(colours).toContain("10,90,250,255")
})
