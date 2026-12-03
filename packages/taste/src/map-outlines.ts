import { isRefusal, props } from "@airdesign/doom"

import detail from "../files/maps/world-detail.json" with { type: "json" }
import core from "../files/variables/core.json" with { type: "json" }
import wide from "../files/variables/formats/wide.json" with { type: "json" }
import { counts } from "./block-props.js"
import { fixedFacts } from "./fixed-facts.js"
import { type MapBounds, type MapRegion, radiansOfDegrees, worldCountries } from "./map-geography.js"

type Point = { readonly x: number; readonly y: number }

const width = wide["layout.slide.w"]
const height = wide["layout.slide.h"]
const bleed = core["layout.map.outlineBleed"]
const outlineDecimals = core["layout.map.outlineDecimals"]
const maxSimplification = core["layout.map.maxSimplification"]
const detailExtent = core["layout.map.detailExtentKilometres"]
const ring = counts({ minimumVertices: 3 })
const degreesOfArc = (units: number) => units / fixedFacts.mapArcUnitsPerDegree

function distanceFromSegment(point: Point, first: Point, last: Point) {
  const dx = last.x - first.x
  const dy = last.y - first.y
  const square = dx * dx + dy * dy
  const along = square === 0 ? 0 : ((point.x - first.x) * dx + (point.y - first.y) * dy) / square
  const t = Math.max(0, Math.min(1, along))
  return Math.hypot(point.x - first.x - t * dx, point.y - first.y - t * dy)
}

function simplify(points: readonly Point[], tolerance: number, start = 0, end = points.length - 1): readonly Point[] {
  const first = points[start]
  const last = points[end]
  if (tolerance === 0 || first === undefined || last === undefined) return points

  let distance = tolerance
  let split = start
  for (let index = start + 1; index < end; index++) {
    const point = points[index]
    if (point === undefined) continue
    const offset = distanceFromSegment(point, first, last)
    if (offset <= distance) continue
    split = index
    distance = offset
  }
  if (split === start) return [first, last]
  return [...simplify(points, tolerance, start, split).slice(0, -1), ...simplify(points, tolerance, split, end)]
}

function clipEdge(ring: readonly Point[], axis: keyof Point, edge: number, direction: number): Point[] {
  const clipped: Point[] = []
  let previous = ring.at(-1)
  if (previous === undefined) return clipped
  for (const point of ring) {
    const inside = direction * (point[axis] - edge) >= 0
    if (inside !== direction * (previous[axis] - edge) >= 0) {
      const t = (edge - previous[axis]) / (point[axis] - previous[axis])
      const x = previous.x + t * (point.x - previous.x)
      const y = previous.y + t * (point.y - previous.y)
      clipped.push(axis === "x" ? { x: edge, y } : { x, y: edge })
    }
    if (inside) clipped.push(point)
    previous = point
  }
  return clipped
}

function clipRing(ring: readonly Point[], margin = bleed): Point[] {
  const x = clipEdge(clipEdge(ring, "x", -margin, 1), "x", width + margin, -1)
  return clipEdge(clipEdge(x, "y", -margin, 1), "y", height + margin, -1)
}

function area(ring: readonly Point[]) {
  let previous = ring.at(-1)
  let twice = 0
  for (const point of ring) {
    if (previous !== undefined) twice += previous.x * point.y - previous.y * point.x
    previous = point
  }
  return Math.abs(twice) / 2
}

function fraction(value: number) {
  return Number(value.toFixed(outlineDecimals)).toString().replace(/^0\./, ".")
}

function packRegion(rings: readonly (readonly Point[])[], viewport: MapBounds, name: string, code: string) {
  const points = rings.flat()
  if (points.length === 0) return []
  const left = Math.min(...points.map(({ x }) => x))
  const top = Math.min(...points.map(({ y }) => y))
  const right = Math.max(...points.map(({ x }) => x))
  const bottom = Math.max(...points.map(({ y }) => y))
  const xSpan = viewport.east - viewport.west
  const ySpan = viewport.north - viewport.south
  const bounds = {
    west: viewport.west + (left / width) * xSpan,
    east: viewport.west + (right / width) * xSpan,
    south: viewport.north - (bottom / height) * ySpan,
    north: viewport.north - (top / height) * ySpan,
  }
  const outline = rings
    .map((points) => {
      const path = points.map(
        ({ x, y }) => `${fraction((x - left) / (right - left))} ${fraction((y - top) / (bottom - top))}`,
      )
      const [first, ...rest] = path.filter((point, index) => point !== path.at(index - 1))
      return first === undefined || new Set([first, ...rest]).size < ring.minimumVertices
        ? ""
        : `M${first}L${rest.join(" ")}Z`
    })
    .join("")
  return outline === "" ? [] : [{ name, code, bounds, outline }]
}

export function clipMapRegions(regions: readonly MapRegion[], viewport: MapBounds): readonly MapRegion[] {
  const sx = width / (viewport.east - viewport.west)
  const sy = height / (viewport.north - viewport.south)
  return regions.flatMap((region) => {
    const { west, south, east, north } = region.bounds
    if (west >= viewport.east || east <= viewport.west || south >= viewport.north || north <= viewport.south) return []
    if (west >= viewport.west && east <= viewport.east && south >= viewport.south && north <= viewport.north)
      return [region]
    const rings = region.outline
      .split("Z")
      .filter(Boolean)
      .map((path) => {
        const coords = path.slice(1).replaceAll("L", " ").trim().split(/ +/).map(Number)
        const points: Point[] = []
        for (let index = 0; index < coords.length; index += 2) {
          const x = west + coords[index]! * (east - west)
          const y = north - coords[index + 1]! * (north - south)
          points.push({ x: (x - viewport.west) * sx, y: (viewport.north - y) * sy })
        }
        return clipRing(points, 0)
      })
    return packRegion(
      rings.filter((ring) => area(ring) > 0),
      viewport,
      region.name,
      region.code,
    )
  })
}

function detailedCountries(viewport: MapBounds): readonly MapRegion[] {
  const sx = width / (viewport.east - viewport.west)
  const sy = height / (viewport.north - viewport.south)
  const countries = detail.countries.filter(
    ({ bounds }) =>
      bounds.west < viewport.east &&
      bounds.east > viewport.west &&
      bounds.south < viewport.north &&
      bounds.north > viewport.south,
  )
  const names = new Map(worldCountries.map(({ code, name }) => [code, name]))
  const projected = new Map<number, Point[]>()

  for (let tolerance = 0; tolerance <= maxSimplification; tolerance = tolerance === 0 ? 1 : tolerance * 2) {
    const simplified = new Map<number, readonly Point[]>()
    const arc = (id: number) => {
      const index = id < 0 ? ~id : id
      let points = simplified.get(index)
      if (points === undefined) {
        let input = projected.get(index)
        if (input === undefined) {
          const coordinates = detail.arcs[index]?.split(" ").map(Number) ?? []
          input = []
          let longitude = 0
          let latitude = 0
          for (let i = 0; i < coordinates.length; i += 2) {
            longitude += coordinates[i] ?? 0
            latitude += coordinates[i + 1] ?? 0
            input.push({
              x: (degreesOfArc(longitude) - viewport.west) * sx,
              y: (viewport.north - degreesOfArc(latitude)) * sy,
            })
          }
          projected.set(index, input)
        }
        points = simplify(input, tolerance)
        simplified.set(index, points)
      }
      return id < 0 ? points.toReversed() : points
    }
    const regions = countries.flatMap(({ code, rings }) => {
      const clipped = rings.map((ring) => clipRing(ring.flatMap((id) => arc(id).slice(0, -1))))
      return packRegion(
        clipped.filter((ring) => area(ring) > tolerance * tolerance),
        viewport,
        names.get(code) ?? code,
        code,
      )
    })
    if (regions.every(({ outline }) => !isRefusal(props.geometry.read({ kind: "path", d: outline })))) return regions
  }
  return worldCountries
}

export function worldCountriesFor(viewport: MapBounds): readonly MapRegion[] {
  const latitude = radiansOfDegrees((viewport.south + viewport.north) / 2)
  const width = (viewport.east - viewport.west) * fixedFacts.earthKilometresPerDegree * Math.cos(latitude)
  const height = (viewport.north - viewport.south) * fixedFacts.earthKilometresPerDegree
  return Math.max(width, height) <= detailExtent && width > 0 && height > 0
    ? detailedCountries(viewport)
    : worldCountries
}
