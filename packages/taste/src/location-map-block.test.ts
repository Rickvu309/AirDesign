import { propOf } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { markPart } from "./block-tree.js"
import { ukMapLicence, ukRegions } from "./map-geography.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { locationMap } from "./blocks/location-map.js"

const look = looks[0]!
const chars = (layer: ReturnType<ReturnType<typeof drawnPart>["layer"]>) => propOf(layer.stored, "text")?.chars
const draw = (props: unknown) => drawnPart((kit) => markPart(locationMap.build(props, kit).frame), look)

describe("location map", () => {
  it("aligns the map with the title and key, and clips neighbouring land at the frame", () => {
    const drawn = draw({})
    const map = drawn.layer("Main map").box
    expect(map.x).toBeCloseTo(drawn.layer("Title").box.x)
    expect(map.y).toBeCloseTo(drawn.layer("Site key").box.y)
    expect(drawn.layer("Region: TLE").box.y).toBeCloseTo(map.y)
    expect(propOf(drawn.layer("Land").stored, "clip")).toBe(true)
  })

  it("keeps region bounds and pin tips in one projection", () => {
    const drawn = draw({
      items: [
        ["Bristol", -2.588, 51.454],
        ["Birmingham", -1.899, 52.487],
      ],
    })
    const southWest = ukRegions.find(({ code }) => code === "TLK")!
    const land = drawn.layer("Region: TLK").box
    const marker = drawn.layer("Pin: Bristol marker").box
    const bounds = southWest.bounds
    expect(marker.x + marker.w / 2).toBeCloseTo(
      land.x + ((-2.588 - bounds.west) / (bounds.east - bounds.west)) * land.w,
    )
    expect(marker.y + marker.h).toBeCloseTo(land.y + ((bounds.north - 51.454) / (bounds.north - bounds.south)) * land.h)
    expect(chars(drawn.layer("Pin: Bristol label"))).toBe("Bristol")
    expect(chars(drawn.layer("Attribution"))).toBe(
      `Source: Office for National Statistics (UK ITL1 boundaries, Jan 2025), ${ukMapLicence}`,
    )
    expect(drawn.problems).toEqual([])
  })

  it("keys larger sets in input order and lists places with unknown coordinates as unmapped", () => {
    const drawn = draw({
      items: [
        ["Bristol", -2.588, 51.454],
        ["Norwich", 1.296, 52.63],
        ["Southampton", -1.404, 50.91],
        ["Reading", null, 51.45],
      ],
    })
    expect(chars(drawn.layer("Pin: Bristol label"))).toBe("1")
    expect(chars(drawn.layer("Pin: Southampton label"))).toBe("3")
    expect(chars(drawn.layer("Site key: Southampton"))).toBe("3  Southampton")
    expect(chars(drawn.layer("Unmapped"))).toContain("Reading")
    expect(drawn.layers.some(({ name }) => name === "Pin: Reading")).toBe(false)
    expect(drawn.problems).toEqual([])
  })

  it("places a site outside the main view in a named inset", () => {
    const items = [
      ["Bristol", -2.588, 51.454],
      ["Belfast", -5.93, 54.597],
    ]
    expect(() => draw({ items })).toThrow(/Belfast.*inset/)
    const drawn = draw({ items, insetRegions: ["TLN"], insetTitle: "Northern Ireland" })
    expect(chars(drawn.layer("Inset title"))).toBe("Northern Ireland")
    expect(
      drawn
        .layer("Inset: Northern Ireland")
        .resolved.children.find((child) => child.id === propOf(drawn.layer("Pin: Belfast").stored, "parent")?.id)
        ?.children.map(({ id }) => id),
    ).toContain(drawn.layer("Pin: Belfast").resolved.id)
    expect(drawn.problems).toEqual([])
  })

  it("names an alternative for more than twelve sites", () => {
    const items = Array.from({ length: 13 }, (_, index) => [`Site ${index}`, -2.588, 51.454])
    expect(() => draw({ items })).toThrow(/twelve|12/)
    expect(() => draw({ items })).toThrow(/comparison/)
  })
})
