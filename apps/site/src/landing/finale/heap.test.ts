import { expect, it } from "vitest"
import { heapStep, hop, layRod, nearestShare, pointOn, restsAfter, settle, type Rod } from "./heap"
import { toys } from "./toys"

const room = { width: 1440, height: 900 }

function dropToys(): Rod[] {
  return toys.map(({ width, radius, arm, axis }, index) =>
    layRod(
      radius * width * 1260,
      Math.max(2, arm * width * 1260),
      { x: 180 + ((index * 547) % 1080), y: -225 - index * 180 },
      (axis * Math.PI) / 180,
    ),
  )
}

function run(rods: readonly Rod[], seconds: number, knob?: Parameters<typeof settle>[3]) {
  for (let step = 0; step < seconds * 120; step += 1) settle(rods, room, step * heapStep, knob)
}

const middle = (rod: Rod) => pointOn(rod, 0.5)

it("drops every toy into the room and lets the heap come to rest", () => {
  const rods = dropToys()
  run(rods, restsAfter)
  const rested = rods.map(middle)
  for (const { x, y } of rested) {
    expect(x).toBeGreaterThan(0)
    expect(x).toBeLessThan(room.width)
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(room.height)
  }
  for (let step = 0; step < 120; step += 1) settle(rods, room, restsAfter)
  rods.forEach((rod, index) => {
    const { x, y } = middle(rod)
    expect(Math.hypot(x - (rested[index]?.x ?? 0), y - (rested[index]?.y ?? 0))).toBeLessThan(1)
  })
})

it("keeps the heap off the button", () => {
  const knob = { x: 720, y: 520, radius: 90 }
  const rods = dropToys()
  run(rods, 10, knob)
  for (const rod of rods) {
    const { x, y } = pointOn(rod, nearestShare(rod, knob))
    expect(Math.hypot(x - knob.x, y - knob.y)).toBeGreaterThan(knob.radius)
  }
})

it("carries a held toy to the hand", () => {
  const rod = layRod(40, 60, { x: 300, y: 800 }, 0)
  const hold = { rod, share: 0.5, to: { x: 700, y: 300 } }
  for (let step = 0; step < 240; step += 1) settle([rod], room, 0, undefined, hold)
  expect(Math.hypot(middle(rod).x - 700, middle(rod).y - 300)).toBeLessThan(12)
})

it("hops when tapped and lands again", () => {
  const rod = layRod(40, 60, { x: 300, y: 860 }, 0)
  run([rod], 1)
  const floor = middle(rod).y
  hop(rod, 2)
  let highest = floor
  for (let step = 0; step < 240; step += 1) {
    settle([rod], room, step * heapStep)
    highest = Math.min(highest, middle(rod).y)
  }
  expect(floor - highest).toBeGreaterThan(80)
  expect(middle(rod).y).toBeCloseTo(floor, 0)
})
