import { type BufferGeometry, SphereGeometry, Vector3 } from "three"
import { describe, expect, it } from "vitest"
import { cells, distanceInside, maskOf, outlineOf } from "./distance.js"
import { fewer } from "./fewer.js"
import { solidMesh, solidMeshes } from "./solid-mesh.js"

const star = (() => {
  const data = new Uint8ClampedArray(cells * cells * 4)
  for (let at = 0; at < cells * cells; at++) {
    const [x, y] = [(at % cells) - 256, Math.floor(at / cells) - 256]
    if (Math.hypot(x, y) < 150 + 70 * Math.cos(5 * Math.atan2(y, x))) data.fill(255, at * 4, at * 4 + 4)
  }
  return maskOf({ data })
})()
const inside = distanceInside(star)
const body = solidMesh({ height: inside.map((far) => Math.sqrt(far) * 0.03), outline: outlineOf(star, inside) }, 4)

function trianglesOf(mesh: BufferGeometry): Vector3[][] {
  const place = mesh.getAttribute("position")
  const index = mesh.getIndex()!
  const corners = Array.from(index.array, (at) => new Vector3().fromBufferAttribute(place, at))
  return Array.from({ length: index.count / 3 }, (_, face) => corners.slice(face * 3, face * 3 + 3))
}

const volumeOf = (mesh: BufferGeometry) =>
  trianglesOf(mesh).reduce((sum, [a, b, c]) => sum + a!.dot(b!.clone().cross(c!)) / 6, 0)

function unmatched(mesh: BufferGeometry): number {
  const ways = new Map<string, number>()
  for (const face of trianglesOf(mesh))
    for (let side = 0; side < 3; side++) {
      const [from, to] = [face[side]!, face[(side + 1) % 3]!].map((corner) =>
        corner
          .toArray()
          .map((part) => (part + 0).toFixed(5))
          .join(),
      ) as [string, string]
      const [key, way] = from < to ? [`${from}|${to}`, 1] : [`${to}|${from}`, -1]
      ways.set(key, (ways.get(key) ?? 0) + way)
    }
  return [...ways.values()].filter((way) => way !== 0).length
}

function farthestOff(mesh: BufferGeometry): number {
  const place = mesh.getAttribute("position")
  const rim = Array.from({ length: place.count }, (_, at) => [place.getX(at), place.getY(at)] as const)
  return Math.max(
    ...Array.from({ length: 10 }, (_, tip) => {
      const angle = (tip * Math.PI) / 5
      const reach = Math.max(...rim.map(([x, y]) => x * Math.cos(angle) + y * Math.sin(angle)))
      const wanted = Math.max(
        ...Array.from({ length: 360 }, (_, step) => {
          const turn = (step * Math.PI) / 180
          return ((150 + 70 * Math.cos(5 * turn)) / 256) * Math.cos(turn - angle)
        }),
      )
      return Math.abs(reach - wanted)
    }),
  )
}

describe("a body made of fewer triangles", () => {
  const targets = [5000, 800, 300, 100]
  const lighter = fewer(body, targets)

  it("is as light as asked, stays closed, and keeps its size", () => {
    for (const [at, mesh] of lighter.entries()) {
      expect(mesh.getIndex()!.count / 3).toBeLessThanOrEqual(targets[at]!)
      expect(unmatched(mesh)).toBe(0)
    }
    const whole = volumeOf(body)
    expect(volumeOf(lighter[1]!) / whole).toBeCloseTo(1, 1)
    expect(volumeOf(lighter[3]!) / whole).toBeGreaterThan(0.75)
  })

  it("keeps the points of its outline", () => {
    expect(farthestOff(lighter[2]!)).toBeLessThan(0.03)
    expect(farthestOff(lighter[3]!)).toBeLessThan(0.08)
  })

  it("keeps its front facing the front, so the photo stays on it", () => {
    const towards = (mesh: BufferGeometry) => {
      const [place, normal, index] = [mesh.getAttribute("position"), mesh.getAttribute("normal"), mesh.getIndex()!]
      let [area, lit] = [0, 0]
      for (let at = 0; at < index.count; at += 3) {
        const [a, b, c] = [index.getX(at), index.getX(at + 1), index.getX(at + 2)]
        const [x, y] = [place.getX(a), place.getY(a)]
        const seen = (place.getX(b) - x) * (place.getY(c) - y) - (place.getX(c) - x) * (place.getY(b) - y)
        if (seen <= 0) continue
        area += seen
        lit += (seen * (normal.getZ(a) + normal.getZ(b) + normal.getZ(c))) / 3
      }
      return lit / area
    }
    const [finest, ...others] = solidMeshes({
      height: inside.map((far) => Math.sqrt(far) * 0.03),
      outline: outlineOf(star, inside),
    })
    for (const mesh of others) expect(towards(mesh)).toBeGreaterThan(towards(finest!) * 0.6)
  })

  it("leaves a body alone that is light already, and keeps every quality of a corner together", () => {
    const ball = new SphereGeometry(1, 24, 16)
    const [same, light] = fewer(ball, [100000, 120])
    expect(trianglesOf(same!)).toHaveLength(24 * 16 * 2 - 48)
    const [place, normal] = [light!.getAttribute("position"), light!.getAttribute("normal")]
    for (let at = 0; at < place.count; at++) {
      const there = new Vector3().fromBufferAttribute(place, at)
      expect(there.length()).toBeCloseTo(1, 5)
      expect(new Vector3().fromBufferAttribute(normal, at).dot(there)).toBeCloseTo(1, 3)
    }
  })
})
