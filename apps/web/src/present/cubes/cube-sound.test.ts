import { expect, it } from "vitest"
import { building, dropping, flying, resting } from "@/present/cubes/cube-motion"
import { knocksOf } from "@/present/cubes/cube-sound"

const view = { centre: [0, 0, 0] as const, turn: 0, tilt: 0, away: 100, scale: 10, dx: 0, dy: 0 }
const paint = { color: "white", opacity: 1, weight: 1 }
const scene = (count: number) => ({
  sketch: {
    cubes: Array.from({ length: count }, (_, at) => ({ at: [at % 20, Math.floor(at / 20), 0] as const, tone: "lit" })),
    ...{ view, shear: 0, seam: paint, shadow: paint, tones: { lit: ["white", "white", "white"] } },
  },
  placed: { view, x: 0, y: 0 },
})

it.each([1, 7, 900])("knocks as %i cubes land, softly enough that it never becomes a roar", (count) => {
  const swarm = building(scene(count))
  const knocks = knocksOf(swarm, 0.55)
  expect(knocks.length).toBeGreaterThan(0)
  expect(knocks.length).toBeLessThanOrEqual(26)
  expect(knocks.map(({ at }) => at)).toEqual(knocks.map(({ at }) => at).toSorted((one, two) => one - two))
  for (const { at, high } of knocks) {
    expect(at).toBeGreaterThan(0)
    expect(at).toBeLessThan(swarm.lasts)
    expect(high).toBeGreaterThan(0)
    expect(high).toBeLessThanOrEqual(1)
  }
})

it("knocks only for the cubes that stay", () => {
  const from = resting(scene(12))
  expect(knocksOf(flying(from, scene(5)), 0.8)).toHaveLength(5)
  expect(knocksOf(dropping(from), 0.8)).toHaveLength(0)
})
