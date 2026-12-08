import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"

const { theme } = styles[0]!
const format = formats[0]!
const options = { theme, size: format.size }
const concepts = [
  { name: "Flood risk", rank: "1" },
  { name: "Wetlands", rank: "2" },
]

it("puts the general concept above the specific concept and labels their proposition", () => {
  const layers = layersOf("concept-map", theme, format)
  const named = (name: string) => layers.find((layer) => layer.name === name)!
  expect(named("Focus question").chars).toBe("How does a town lower flood risk?")
  expect(named("Flood risk").box.y).toBeLessThan(named("Wetlands").box.y)
  expect(named("Wetlands → Flood barriers").chars).toBe("slow flow to")
  expect(named("Storm runoff example").chars).toBe("e.g. car parks")
  expect(named("Site defences → Flood barriers").chars).toBe("include")
  const center = (name: string) => named(name).box.x + named(name).box.w / 2
  expect(center("Storm runoff")).toBeCloseTo(center("Wetlands"))
  expect(center("Critical sites")).toBeCloseTo(center("Flood barriers"))
  expect(layers.filter(({ shape }) => shape === "line").every(({ chars }) => Boolean(chars?.trim()))).toBe(true)
})

it("accepts a single proposition and refuses a link without a phrase", () => {
  const link = { from: "Flood risk", to: "Wetlands" }
  expect(() => block("concept-map", { concepts, links: [{ ...link, says: "is reduced by" }] }, options)).not.toThrow()
  expect(() => block("concept-map", { concepts, links: [{ ...link, says: "" }] }, options)).toThrow(
    /links.*linking phrase/,
  )
})
