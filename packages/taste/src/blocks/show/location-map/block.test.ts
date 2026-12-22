import { propOf } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { ukMapLicence, ukRegions } from "../../../tree/index.js"
import { drawnPart, looks } from "../../../testing/drawn-part.js"
import { locationMap } from "./block.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const look = looks[0]!
const chars = (layer: ReturnType<ReturnType<typeof drawnPart>["layer"]>) => propOf(layer.stored, "text")?.chars
const draw = (props: unknown) => drawnPart((kit) => locationMap.build(props, kit).frame, look)
const crowded = [
  ["Bristol", -2.588, 51.454],
  ["Cardiff", -3.179, 51.481],
  ["Swindon", -1.78, 51.56],
  ["Reading", null, 51.45],
]

describe("location map", () => {
  it("aligns the map with the title and key, and clips neighbouring land at the frame", () => {
    const drawn = draw({ items: crowded })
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
    expect(chars(drawn.layer("Name: Bristol"))).toBe("Bristol")
    expect(chars(drawn.layer("Attribution"))).toBe(
      `Source: Office for National Statistics (UK ITL1 boundaries, Jan 2025), ${ukMapLicence}`,
    )
    expect(drawn.problems).toEqual([])
  })

  it("names pins beside them through the shared legend path when every name clears", () => {
    let asked = 0
    const drawn = drawnPart(
      (kit) =>
        locationMap.build(
          {},
          {
            ...kit,
            legendNames(...args) {
              asked += 1
              return kit.legendNames(...args)
            },
          },
        ).frame,
      look,
    )
    expect(asked).toBe(1)
    for (const name of ["Birmingham depot", "Norwich depot", "Newport depot", "Plymouth depot"]) {
      expect(chars(drawn.layer(`Name: ${name}`))).toBe(name)
      expect(drawn.layers.some((layer) => layer.name === `Pin: ${name} label`)).toBe(false)
    }
    expect(drawn.layers.some(({ name }) => name.startsWith("Site key"))).toBe(false)
    expect(drawn.problems).toEqual([])
  })

  it("falls back to the numbered key in input order when pins crowd, listing unknown places as unmapped", () => {
    const drawn = draw({ items: crowded })
    expect(chars(drawn.layer("Pin: Bristol label"))).toBe("1")
    expect(chars(drawn.layer("Pin: Swindon label"))).toBe("3")
    expect(chars(drawn.layer("Site key: Swindon"))).toBe("3  Swindon")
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

  it("notes more than twelve sites and splits their key into two columns", () => {
    const items = Array.from({ length: 14 }, (_, at) => [
      `Site ${String(at + 1)}`,
      -4 + (at % 5) * 1.1,
      50.8 + Math.floor(at / 5) * 0.9,
    ])
    expect(noted("location-map", { items })).toEqual(drawnWith(["items", "block-count", "comparison block"]))
    const drawn = draw({ items })
    expect(chars(drawn.layer("Site key continued: Site 14"))).toBe("14  Site 14")
    expect(drawn.layers.filter(({ name }) => /^Site key( continued)?$/.test(name))).toHaveLength(2)
  })
})
