import { describe, expect, it } from "vitest"
import { pack } from "../packed/index.js"
import { triangulate } from "./mesh.js"

const around = 24
const positions: number[] = []
const indices: number[] = []
for (let i = 0; i < around; i++) {
  const a = (2 * Math.PI * i) / around
  positions.push(10 * Math.cos(a), 10 * Math.sin(a), 0, 10 * Math.cos(a), 10 * Math.sin(a), 30)
  const low = 2 * i,
    next = 2 * ((i + 1) % around)
  indices.push(low, next, next + 1, low, next + 1, low + 1)
}

describe("a packed mesh's shading", () => {
  it("points each wall normal straight out, with no seam across the quads", () => {
    const packed = pack(positions, indices)
    let worst = 1
    triangulate({ kind: "mesh", data: packed!.data }, (...corners) => {
      for (const { p, n } of corners) {
        const r = Math.hypot(p[0], p[1] - 0)
        worst = Math.min(worst, (p[0] * n[0] + p[1] * n[1]) / r)
      }
    })
    expect(worst).toBeGreaterThan(0.9999)
  })
})
