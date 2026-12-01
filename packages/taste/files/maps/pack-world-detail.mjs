import { readFileSync, writeFileSync } from "node:fs"

const [source, output] = process.argv.slice(2)
const { arcs, objects } = JSON.parse(readFileSync(source, "utf8"))
const [{ geometries }] = Object.values(objects)
const countries = geometries
  .map(({ arcs: polygons, properties, type }) => {
    const rings = type === "Polygon" ? polygons : polygons.flat()
    const points = rings.flatMap((ring) => ring.flatMap((id) => arcs[id < 0 ? ~id : id]))
    return {
      code: properties.ADM0_A3,
      bounds: {
        west: Math.min(...points.map(([x]) => x)),
        south: Math.min(...points.map(([, y]) => y)),
        east: Math.max(...points.map(([x]) => x)),
        north: Math.max(...points.map(([, y]) => y)),
      },
      rings,
    }
  })
  .sort((a, b) => a.code.localeCompare(b.code, "en"))

const coordinates = arcs.map((arc) => {
  let previousX = 0
  let previousY = 0
  return arc
    .map(([longitude, latitude]) => {
      const x = Math.round(longitude * 1_000)
      const y = Math.round(latitude * 1_000)
      const delta = `${x - previousX} ${y - previousY}`
      previousX = x
      previousY = y
      return delta
    })
    .join(" ")
})
writeFileSync(output, JSON.stringify({ arcs: coordinates, countries }, null, 2) + "\n")
