import { describe, expect, it } from "vitest"
import { cells, distanceInside, maskOf, outlineOf } from "./distance.js"
import { solidMesh } from "./solid-mesh.js"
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
  const mesh = solidMesh(height, outlineOf(mask, inside), step)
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
