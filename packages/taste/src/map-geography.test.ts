import { describe, expect, it } from "vitest"

import { ukRegions, worldCountries } from "./map-geography.js"
import { kitFor } from "./parts/index.js"

describe("map geography", () => {
  it.each([
    { name: "world", regions: worldCountries, count: 242 },
    { name: "UK", regions: ukRegions, count: 12 },
  ])("can draw every named $name region as a Doom outline", ({ regions, count }) => {
    const kit = kitFor({ name: "Map" })
    expect(regions).toHaveLength(count)
    expect(new Set(regions.map((region) => region.code)).size).toBe(count)
    for (const region of regions) {
      const { west, east, south, north } = region.bounds
      expect(west, region.name).toBeGreaterThanOrEqual(-180)
      expect(east, region.name).toBeLessThanOrEqual(180)
      expect(south, region.name).toBeGreaterThanOrEqual(-90)
      expect(north, region.name).toBeLessThanOrEqual(90)
      expect(west, region.name).toBeLessThan(east)
      expect(south, region.name).toBeLessThan(north)
      expect(kit.part("region", { name: region.name, outline: region.outline }).props?.geometry).toEqual({
        kind: "path",
        d: region.outline,
      })
    }
  })
})
