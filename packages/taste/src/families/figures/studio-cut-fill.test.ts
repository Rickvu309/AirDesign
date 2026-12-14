import { describe, expect, it } from "vitest"
import { partAt } from "./studio-anchors.js"
import { camera, sweep } from "./studio-depth.js"
import { readStudio } from "./studio-scene.js"

const tube = (name: string, radius: number, bore: number) => ({
  name,
  material: name,
  shape: { kind: "cylinder", radius, bore, height: 80, segments: 96 },
})

const scene = (parts: readonly object[]) =>
  readStudio({
    camera: { azimuth: 30, elevation: 55 },
    parts,
    studio: {
      materials: [
        { name: "Outer", finish: "steel" },
        { name: "Middle", finish: "copper" },
        { name: "Inner", finish: "aluminum" },
      ],
      section: { at: [0, 0, 20], toward: [0, 0, 1] },
    },
  })

function cutFace(parts: readonly object[]) {
  const shown = scene(parts)
  const { ids, caps, width, height } = sweep(shown.faces, camera, 0, undefined, undefined, undefined, shown.cut)
  let flips = 0,
    capped = 0,
    last = 0
  for (let i = 0; i < ids.length; i++) {
    const seen = ids[i] ? (caps[i] ? 1 : -1) * (partAt(ids[i]!) + 1) : 0
    if (caps[i]) capped++
    if (i % width && seen !== last) flips++
    last = seen
  }
  return { flips, capped, rows: height }
}

const rings = [tube("Outer", 30, 20), tube("Middle", 20, 12), tube("Inner", 12, 0)]
const solids = [tube("Outer", 30, 0), tube("Middle", 20, 0), tube("Inner", 12, 0)]

describe("a studio section through rings that share a wall", () => {
  it("draws each ring's cut face as one even band", () => {
    const { flips, rows } = cutFace(rings)
    expect(flips / rows).toBeLessThan(12)
  })

  it("covers the same cut face as solids that nest", () => {
    const shared = cutFace(rings)
    const nested = cutFace(solids)
    expect(nested.flips / nested.rows).toBeLessThan(12)
    expect(Math.abs(shared.capped - nested.capped) / nested.capped).toBeLessThan(0.02)
  })
})
