import { describe, expect, it } from "vitest"

import { picture, records, text } from "./block-props.js"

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
