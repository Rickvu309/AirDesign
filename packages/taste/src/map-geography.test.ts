import { describe, expect, it } from "vitest"

import { ukRegions, worldCountries } from "./map-geography.js"
import { worldCountriesFor } from "./map-outlines.js"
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

const countryGroup = { west: -0.672, east: 20.672, south: 46.6, north: 55.4 }
const neighbours = ["DEU", "CHE", "AUT", "CZE", "BEL", "NLD", "DNK"]

function verticesPerHundredPixels(region: (typeof worldCountries)[number], outline: string) {
  const { west, east, south, north } = region.bounds
  const width = (1920 * (east - west)) / (countryGroup.east - countryGroup.west)
  const height = (1080 * (north - south)) / (countryGroup.north - countryGroup.south)
  let perimeter = 0
  let vertices = 0
  for (const ring of outline.split("Z")) {
    const points = Array.from(ring.matchAll(/([\d.]+) ([\d.]+)/g), ([, x, y]) => ({
      x: Number(x) * width,
      y: Number(y) * height,
    }))
    vertices += points.length
    for (const [index, point] of points.entries()) {
      const previous = points.at(index - 1) ?? point
      perimeter += Math.hypot(point.x - previous.x, point.y - previous.y)
    }
  }
  return (vertices * 100) / perimeter
}

it("keeps at least four vertices per 100 pixels of country outline around Germany", () => {
  const regions = worldCountriesFor(countryGroup).filter(({ code }) => neighbours.includes(code))
  expect(regions).toHaveLength(neighbours.length)
  const kit = kitFor({ name: "Central Europe" })
  for (const region of regions) {
    const geometry = kit.part("region", { name: region.name, outline: region.outline }).props?.geometry
    expect(geometry).toEqual({ kind: "path", d: region.outline })
    expect(verticesPerHundredPixels(region, region.outline), region.name).toBeGreaterThanOrEqual(4)
  }
})

it("uses the overview for world spans and detailed outlines for a continent", () => {
  expect(worldCountriesFor({ west: -180, east: 180, south: -90, north: 90 })).toBe(worldCountries)
  const germany = ({ code }: { code: string }) => code === "DEU"
  const continent = worldCountriesFor({ west: -15, east: 39, south: 38, north: 62 })
  expect(continent.find(germany)?.outline.length).toBeGreaterThan(
    (worldCountries.find(germany)?.outline.length ?? 0) * 4,
  )
})

it("crops the detailed paths of a large country to a coastal viewport and keeps them drawable", () => {
  const coast = { west: -133, east: -123, south: 47, north: 53 }
  const regions = worldCountriesFor(coast)
  const canada = regions.find(({ code }) => code === "CAN")
  expect(canada?.bounds).toMatchObject({
    north: expect.closeTo(coast.north, 1),
  })
  expect(canada?.bounds.west).toBeGreaterThan(coast.west - 0.05)
  expect(canada?.bounds.east).toBeLessThan(coast.east + 0.05)
  expect(canada?.outline.length).toBeGreaterThan(2_000)
  const kit = kitFor({ name: "Pacific coast" })
  for (const region of regions) {
    expect(kit.part("region", { outline: region.outline }).props?.geometry).toEqual({
      kind: "path",
      d: region.outline,
    })
  }
})
