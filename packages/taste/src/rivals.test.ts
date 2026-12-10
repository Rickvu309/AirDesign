import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "./index.js"
import { layersOf } from "./testing/layers.js"

const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const place = (name: string, props: object) => block(name, props, deck)

function wordsOf(name: string, props: object) {
  const { doom: fold } = doom.doomFromTree({ ...deck, slides: [{ children: [place(name, props)] }] })
  return [...fold.nodes.values()].flatMap((node) => doom.propOf(node, "text")?.chars ?? [])
}

it("draws equal amounts at equal lengths on either side of a shared measure", () => {
  const layers = layersOf("head-to-head", deck.theme, formats[0]!)
  expect(layers.some(({ name }) => name.startsWith("Highlight: "))).toBe(false)
  const bars = layers.filter(({ name }) => name.startsWith("Bar: "))
  const [left, right] = bars.slice(-2)
  expect(left?.box.w).toBeGreaterThan(0)
  expect(left?.box.w).toBeCloseTo(right?.box.w ?? 0)
  expect(left!.box.x + left!.box.w).toBeLessThan(right!.box.x)
  expect(bars[0]!.box.w / bars[1]!.box.w).toBeCloseTo(97 / 91)
  expect(bars[0]!.box.w / bars[4]!.box.w).toBeCloseTo(97 / 92)
  expect(
    wordsOf("head-to-head", {
      rows: [
        ["Returns (%)", [0, null]],
        ["Renewals (%)", [60, 50]],
      ],
    }),
  ).toEqual(expect.arrayContaining(["0", "No data"]))
  expect(() => place("head-to-head", { rivals: ["A", "B", "C"] })).toThrow(/competitor grid/i)
})

it("preserves panel order and distinguishes zero from an unknown assessment", () => {
  const { doom: fold, slides } = doom.doomFromTree({
    ...deck,
    slides: [{ children: [place("vendor-shortlist", {})] }],
  })
  const textEdges = new Map<string, number>()
  const read = (layers: readonly doom.Resolved[], offset: number) => {
    for (const layer of layers) {
      const left = offset + layer.box.x
      const line = layer.text?.lines[0]
      const name = doom.propOf(fold.nodes.get(doom.readNodeId(layer.id)!), "name")
      if (line !== undefined && name !== undefined) textEdges.set(name, left + line.x)
      read(layer.children, left)
    }
  }
  read(doom.resolveSlide(fold, slides[0]!, doom.measureWith({})), 0)
  expect(textEdges.get("Vendor")).toBeTypeOf("number")
  expect(textEdges.get("Result")).toBe(textEdges.get("Vendor"))
  const vendors = [{ name: "Firth", score: "0" }, { name: "Bracken" }]
  const words = wordsOf("vendor-shortlist", { vendors })
  expect(words.indexOf("Firth")).toBeLessThan(words.indexOf("Bracken"))
  expect(words.filter((said) => / \/ 4$/u.test(said))).toEqual(["0 / 4"])
  expect(words.some((said) => /not assessed|unknown/iu.test(said))).toBe(false)
  expect(() => place("vendor-shortlist", { vendors: [...vendors, { name: "Ash" }, { name: "Elm" }] })).toThrow(
    /comparison table/i,
  )
})

it("draws the reported interval and suppresses a winner when assignment is suspect", () => {
  const layers = layersOf("test-result", deck.theme, formats[0]!)
  const interval = layers.find(({ name }) => name === "Interval")
  const effect = layers.find(({ name }) => name === "Effect")
  const zeroLine = layers.find(({ name }) => name === "No change")
  expect(zeroLine?.box.y).toBeLessThan(interval!.box.y - interval!.box.h)
  expect(zeroLine!.box.y + zeroLine!.box.h).toBeGreaterThan(interval!.box.y + 2 * interval!.box.h)
  const zeroLabel = layers.find(({ chars }) => chars === "No difference")
  expect(zeroLabel?.box.y).toBeGreaterThan(zeroLine!.box.y + zeroLine!.box.h)
  expect(interval?.path).toBeDefined()
  const zeroX = zeroLine!.box.x + zeroLine!.box.w / 2
  expect(zeroLabel!.box.x + zeroLabel!.box.w / 2).toBeCloseTo(zeroX)
  expect((interval!.box.x - zeroX) / interval!.box.w).toBeCloseTo(1.2 / (4 - 1.2))
  const low = layers.find(({ name }) => name === "Lower bound")!.box
  const high = layers.find(({ name }) => name === "Upper bound")!.box
  expect(low.x + low.w / 2).toBeCloseTo(interval!.box.x)
  expect(high.x + high.w / 2).toBeCloseTo(interval!.box.x + interval!.box.w)
  expect(effect?.box.x).toBeGreaterThan(interval!.box.x + interval!.box.w)
  const words = wordsOf("test-result", { title: "One step wins", sampleRatioMismatch: "yes" })
  expect(words).toContain("Sample ratio mismatch")
  expect(words).not.toContain("One step wins")
  expect(wordsOf("test-result", { controlResult: null })).toContain("Insufficient data")
  expect(wordsOf("test-result", { interval: [] })).toContain("Interval unavailable")
  expect(wordsOf("test-result", { controlResult: 62, treatmentResult: 61, interval: [-2, -0.1] })).toContain("−0.1")
})
