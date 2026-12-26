import { describe, expect, it } from "vitest"
import { cells, distanceInside, maskOf, outlineOf } from "./distance.js"
import { solidMesh, solidMeshes } from "./solid-mesh.js"
import { allOf } from "./sources.js"

const photo = (high: number) => {
  const data = new Uint8ClampedArray(cells * cells * 4)
  const from = Math.round((cells * (1 - high)) / 2)
  data.fill(255, from * cells * 4, (cells - from) * cells * 4)
  return { data }
}

function openEdges(high: number, step: number): number {
  const mask = maskOf(photo(high))
  const inside = distanceInside(mask)
  const height = inside.map((far) => Math.min(1, far / 7) * 0.4)
  const mesh = solidMesh({ height, outline: outlineOf(mask, inside) }, step)
  const place = mesh.getAttribute("position")
  const corner = (at: number) =>
    [place.getX(at), place.getY(at), place.getZ(at)].map((value) => value.toFixed(5)).join(" ")
  const seen = new Map<string, number>()
  const index = mesh.getIndex()!
  for (let at = 0; at < index.count; at += 3)
    for (let side = 0; side < 3; side++) {
      const [a, b] = [corner(index.getX(at + side)), corner(index.getX(at + ((side + 1) % 3)))]
      if (a === b) continue
      const edge = [a, b].sort().join("|")
      seen.set(edge, (seen.get(edge) ?? 0) + 1)
    }
  return [...seen.values()].filter((times) => times % 2 === 1).length
}

describe("a whole photo as a solid", () => {
  it.each([
    { photo: "a wide photo", high: 9 / 16 },
    { photo: "a square photo", high: 1 },
  ])("is closed on every side when it is $photo", ({ high }) => {
    for (const step of [4, 16]) expect(openEdges(high, step)).toBe(0)
  })
})

describe("simpler shapes for far away copies", () => {
  it("never lose a thin ring, a thin pole or a net, and stay light", () => {
    const drawn = (inside: (x: number, y: number) => boolean) => {
      const data = new Uint8ClampedArray(cells * cells * 4)
      for (let at = 0; at < cells * cells; at++)
        if (inside(at % cells, Math.floor(at / cells))) data.fill(255, at * 4, at * 4 + 4)
      return { data }
    }
    const ring = drawn((x, y) => Math.abs(Math.hypot(x - 256, y - 256) - 180) < 10)
    const pole = drawn((x, y) => Math.abs(x - 270) < 10 && Math.abs(y - 256) < 200)
    const net = drawn((x, y) => Math.min(x, y) > 40 && Math.max(x, y) < 470 && Math.min(x % 16, y % 16) < 4)
    for (const thin of [ring, pole, net]) {
      const mask = maskOf(thin)
      const inside = distanceInside(mask)
      const meshes = solidMeshes({
        height: inside.map((far) => Math.min(1, far / 7) * 0.4),
        outline: outlineOf(mask, inside),
      })
      const seen = meshes.map((mesh) => {
        const place = mesh.getAttribute("position")
        const index = mesh.getIndex()!
        let area = 0
        for (let at = 0; at < index.count; at += 3) {
          const [a, b, c] = [index.getX(at), index.getX(at + 1), index.getX(at + 2)]
          const [x, y] = [place.getX(a), place.getY(a)]
          area += Math.abs((place.getX(b) - x) * (place.getY(c) - y) - (place.getX(c) - x) * (place.getY(b) - y))
        }
        return area
      })
      for (const area of seen) expect(area / seen[0]!).toBeGreaterThan(0.75)
      for (const area of seen) expect(area / seen[0]!).toBeLessThan(1.25)
      const heavy = meshes.map((mesh) => mesh.getIndex()!.count / 3)
      expect(heavy[3]!).toBeLessThanOrEqual(4500)
      expect(heavy[5]!).toBeLessThanOrEqual(1000)
    }
  })
})

describe("pictures that load side by side", () => {
  it("fail only after the slowest has come, and the ones that came are let go", async () => {
    const order: string[] = []
    const slow = new Promise<string>((resolve) => {
      setTimeout(() => {
        order.push("slow")
        resolve("slow")
      }, 5)
    })
    const both = allOf<readonly [string, string]>([Promise.reject(new Error("gone")), slow], (item) => {
      order.push(`dropped ${item}`)
    })
    await expect(both).rejects.toThrow("gone")
    expect(order).toEqual(["slow", "dropped slow"])
  })
})

describe("the lighter copies of a solid", () => {
  const shapedAs = (legs: readonly number[], wide: number) => {
    const data = new Uint8ClampedArray(cells * cells * 4)
    for (const from of legs)
      for (let row = 40; row < 470; row++) data.fill(255, (row * cells + from) * 4, (row * cells + from + wide) * 4)
    const mask = maskOf({ data })
    const inside = distanceInside(mask)
    return solidMeshes({
      height: inside.map((far) => Math.min(1, far / 7) * 0.2),
      outline: outlineOf(mask, inside),
    }).map((mesh) => mesh.getIndex()!.count / 3)
  }

  it("keep thin legs in a crowd of hundreds, and stay light enough for a crowd of thousands", () => {
    const [legs, body] = [shapedAs([100, 250, 400], 13), shapedAs([100], 300)]
    expect(legs[2]!).toBeGreaterThan(1000)
    for (const sizes of [legs, body]) {
      expect(sizes[3]!).toBeLessThan(sizes[0]! / 10)
      expect(sizes[4]!).toBeLessThan(1500)
    }
  })
})
