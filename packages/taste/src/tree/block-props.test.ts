import { describe, expect, it } from "vitest"

import { keysOf, picture, readProps, records, text } from "./block-props.js"
import { choice } from "./choice-property.js"
import { keyed } from "./keyed.js"
import { BlockPropertyError } from "./property-error.js"

const asset = "a".repeat(64)
const tiles = records({ label: text(""), picture: picture() }, [{ label: "Crane" }], { min: 1, max: 3 })

describe("a list of records", () => {
  it("takes items whose fields its schema names and accepts, leaving out any field", () => {
    expect(tiles.accepts([{ label: "Crane", picture: asset }, {}])).toBe(true)
    expect(tiles.accepts([{ label: "Crane", colour: "red" }])).toBe(false)
    expect(tiles.accepts([{ picture: "https://example.com/crane.jpg" }])).toBe(false)
    expect(tiles.accepts([])).toBe(false)
    expect(tiles.accepts([{}, {}, {}, {}])).toBe(false)
  })

  it("names each picture inside it by the item's place, and swaps it for what it was stored as", () => {
    const seen: string[] = []
    const swapped = tiles.pictures?.(
      [{ label: "Crane", picture: "https://example.com/crane.jpg" }, { label: "Carrier" }, { picture: asset }],
      "tiles",
      (name, field) => {
        seen.push(`${field} ${name}`)
        return name === asset ? name : asset
      },
    )
    expect(seen).toEqual([`tiles.0.picture https://example.com/crane.jpg`, `tiles.2.picture ${asset}`])
    expect(swapped).toEqual([{ label: "Crane", picture: asset }, { label: "Carrier" }, { picture: asset }])
  })
})

describe("the keys a block names its repeated items by", () => {
  it("are the items' labels, so inserting, deleting or reordering items keeps every other item's key", () => {
    const keys = (labels: readonly string[]) => new Map(labels.map((label, at) => [label, keysOf(labels)[at]]))
    const before = keys(["London", "Paris", "Berlin"])
    expect([...before.values()]).toEqual(["London", "Paris", "Berlin"])
    for (const after of [
      ["Madrid", "London", "Paris", "Berlin"],
      ["London", "Berlin"],
      ["Berlin", "London", "Paris"],
    ])
      for (const [label, key] of keys(after)) if (before.has(label)) expect(key).toBe(before.get(label))
  })

  it("number a repeated label from the label, so the first one keeps its key when a copy follows it", () => {
    expect(keysOf(["Paris", "Paris", "Berlin", "Paris"])).toEqual(["Paris", "Paris 2", "Berlin", "Paris 3"])
    expect(keysOf(["Paris 2", "Paris", "Paris"])).toEqual(["Paris 2", "Paris", "Paris 3"])
  })

  it("fall back to the item's place for an empty label or one the block keeps for its own layer", () => {
    expect(keysOf(["", "Header", " "], (at) => `Row ${String(at + 1)}`, ["Header"])).toEqual([
      "Row 1",
      "Row 2",
      "Row 3",
    ])
    expect(keysOf(["", "1"])).toEqual(["1", "1 2"])
  })

  it("read a long or multi-line label as one short line, inside a layer name's limit", () => {
    const long = `${"A long label ".repeat(30)}end`
    const [key = ""] = keysOf([long])
    expect(keysOf([" Two\nlines  here "])).toEqual(["Two lines here"])
    expect(key.length).toBeLessThanOrEqual(60)
    expect(keysOf([long, `${long} with a different end`])).toEqual([key, `${key} 2`])
  })
})

describe("a value an agent names by a synonym", () => {
  const mood = choice(["smile", "sad"] as const, "smile", { happy: "smile" })
  const look = keyed({ outfit: ["school", "casual"], hair: ["bob", "long"] }, {}, { outfit: { uniform: "school" } })

  it("reads as the name it stands for, and an unknown name is still refused", () => {
    expect(readProps("face", { mood }, { mood: "happy" })).toEqual({ mood: "smile" })
    expect(() => readProps("face", { mood }, { mood: "joyful" })).toThrow(BlockPropertyError)
    expect(readProps("person", { look }, { look: { outfit: "uniform", hair: "long" } })).toEqual({
      look: { outfit: "school", hair: "long" },
    })
  })

  it("names the one key or value in an object that is wrong, with what it takes", () => {
    const fault = (value: unknown) => {
      try {
        readProps("person", { look }, { look: value })
      } catch (error) {
        return error instanceof BlockPropertyError ? [error.field, error.message] : undefined
      }
      return undefined
    }
    expect(fault({ outfit: "coat", hair: "long" })).toEqual([
      "look.outfit",
      'person: look.outfit "coat" is not one of school, casual.',
    ])
    expect(fault({ skin: "tan" })).toEqual(["look.skin", "person: look has no skin. Its keys are outfit, hair."])
  })
})
