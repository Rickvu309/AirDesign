import { expect, it } from "vitest"
import { newTrip, pressing, shareThere, travel, type Trip } from "./agent-trips"

function run(start: Trip, seconds: number) {
  let trip: Trip | undefined = start
  let changes = 0
  const shares: number[] = []
  for (let frame = 0; frame < seconds * 60 && trip !== undefined; frame += 1) {
    const next = travel(trip, 1 / 60)
    changes += next.changesNow ? 1 : 0
    trip = next.trip
    if (trip !== undefined) shares.push(shareThere(trip))
  }
  return { trip, changes, shares }
}

it("goes there, makes one change and comes back", () => {
  const { trip, changes, shares } = run(newTrip, 3)
  expect(trip).toBeUndefined()
  expect(changes).toBe(1)
  expect(Math.max(...shares)).toBe(1)
  expect(shares.at(-1)).toBeLessThan(0.05)
})

it("makes its change while the cursor presses on the spot", () => {
  const { trip } = travel({ ...newTrip, seconds: 0.75 }, 0.02)
  expect(trip?.changed).toBe(true)
  expect(trip && pressing(trip)).toBe(true)
  expect(trip && shareThere(trip)).toBe(1)
})

it("goes once more when asked again on the way", () => {
  const { trip, changes } = run({ ...newTrip, again: true }, 5)
  expect(trip).toBeUndefined()
  expect(changes).toBe(2)
})

it("changes even when one slow frame covers the whole trip", () => {
  expect(travel(newTrip, 9)).toEqual({ trip: undefined, changesNow: true })
})
