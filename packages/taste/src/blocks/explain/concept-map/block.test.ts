import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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

const mapOf = (ranks: readonly number[]) => {
  const all = ranks.flatMap((count, rank) =>
    Array.from({ length: count }, (_, at) => ({
      name: `C${String(rank + 1)}${String(at + 1)}`,
      rank: String(rank + 1),
    })),
  )
  return {
    concepts: all,
    links: all.slice(1).map(({ name, rank }) => ({ from: `C${String(Number(rank) - 1)}1`, to: name, says: "uses" })),
  }
}

it("notes a crowded rank, too many concepts and a loose branch, and draws what fits", () => {
  expect(notedDraw("concept-map", {}).notes).toEqual([])
  const wide = notedDraw("concept-map", mapOf([1, 4]))
  expect(wide).toMatchObject({ refused: undefined, problems: [] })
  expect(wide.notes).toEqual([{ field: "concepts", code: "block-count", note: expect.stringContaining("4 items") }])
  const many = notedDraw("concept-map", mapOf([1, 3, 3, 6]))
  expect(many.notes[0]).toMatchObject({ code: "block-count", note: expect.stringContaining("13 concepts") })
  expect(many.refused).toMatch(/^box: .*px of width/)
  const loose = mapOf([1, 2])
  const lone = notedDraw("concept-map", { ...loose, links: loose.links.slice(1) })
  expect(lone).toMatchObject({ refused: undefined, problems: [] })
  expect(lone.notes).toEqual([{ field: "concepts", code: "block-form", note: expect.stringContaining("C21") }])
})
