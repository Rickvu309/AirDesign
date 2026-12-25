import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three"
import { describe, expect, it } from "vitest"
import { landMesh, risenAt } from "./land-mesh.js"
import { landOf, paintedFrom } from "./land.js"

const wide = 96
const high = 72
const sky = 0
const ridge = 0.1
const cliff = 0.35
const water = (row: number) => 0.4 + ((row - 56) / 16) * 0.6

const depthAt = (column: number, row: number) =>
  row >= 56 ? water(row) : row >= 40 && column < 60 ? cliff : row >= 26 ? ridge : sky

const near = Float32Array.from({ length: wide * high }, (_, at) => depthAt(at % wide, Math.floor(at / wide)))
const land = landOf({ wide, high, near }, 14)
const cell = (column: number, row: number) => row * wide + column

function surfacesUp(step: number, eye: Vector3, across: number): number[] {
  const mesh = new Mesh(landMesh(land, { width: 2, height: 1.5 }, step), new MeshBasicMaterial({ side: DoubleSide }))
  const ray = new Raycaster()
  return Array.from({ length: 120 }, (_, at) => {
    const toward = new Vector3(across, -0.1 + at * 0.005, 0).sub(new Vector3(0, 0, 2.78)).normalize()
    ray.set(eye, toward)
    const [hit] = ray.intersectObject(mesh)
    return hit === undefined ? Infinity : 2.78 - hit.point.z
  })
}

describe("the land in a photo", () => {
  it("is painted behind an edge with what lies past it, never with the thing in front", () => {
    for (let row = 40; row < 48; row++) {
      expect(land.behind[cell(30, row)]).toBeCloseTo(ridge, 2)
      const from = Math.floor(paintedFrom(land, cell(30, row)) / wide)
      expect(from).toBeGreaterThanOrEqual(26)
      expect(from).toBeLessThan(40)
    }
  })

  it.each([1, 2, 4])("has no hole between a cliff, the ridge behind it and the sky at step %i", (step) => {
    for (const [x, y] of [
      [0, 0],
      [0, 0.35],
      [0.3, 0.2],
    ]) {
      const far = surfacesUp(step, new Vector3(x, y, 2.4), -0.3)
      expect(Math.max(...far)).toBeLessThan(Infinity)
      const drops = far.filter((value, at) => at > 0 && value < far[at - 1]! * 0.8)
      expect(drops, `from ${x}, ${y}`).toEqual([])
    }
  })

  it("stands up from its cliffs and leaves water and sky on the paper", () => {
    expect(risenAt(land, cell(40, 36))).toBe(1)
    expect(risenAt(land, cell(40, 64))).toBe(0)
    expect(risenAt(land, cell(40, 10))).toBe(0)
  })

  it("keeps a sky whole when its depth is a little noisy", () => {
    const noisy = near.map((own, at) => Math.max(0, own + (((at * 7919) % 11) - 5) / 255))
    const { from } = landOf({ wide, high, near: noisy }, 14)
    const cut = from.subarray(0, cell(0, 20)).filter((source) => source >= 0).length
    expect(cut).toBe(0)
  })

  it("stands up as one whole sheet when the photo has no depth", () => {
    const flat = landOf({ wide, high, near: new Float32Array(wide * high).fill(1) }, 14)
    expect(flat.from.every((source) => source === -1)).toBe(true)
    expect(risenAt(flat, cell(40, 30))).toBe(1)
  })
})
