import { expect, it } from "vitest"
import type { AnyFilm } from "@/film-read/read-film"
import { shotArrivals } from "./shot-arrivals"

const filmOf = (...ids: readonly string[]) =>
  ({ bpm: 120, fps: 24, shots: ids.map((id) => ({ id, beats: 2 })) }) as unknown as AnyFilm

it("plays a new shot, and plays on when the next one arrives behind it", () => {
  const arrivals = shotArrivals()
  arrivals.add(["one"])
  expect(arrivals.next(filmOf(), false)).toBeNull()
  expect(arrivals.next(filmOf("one"), false)).toEqual({ from: 0, to: 23 })
  arrivals.add(["two", "three"])
  expect(arrivals.next(filmOf("one", "two"), true)).toEqual({ to: 47 })
  expect(arrivals.next(filmOf("one", "two"), true)).toBeNull()
  expect(arrivals.next(filmOf("one", "two", "three"), true)).toEqual({ to: 71 })
})

it("keeps a shot that arrives elsewhere until the one on screen has ended", () => {
  const arrivals = shotArrivals()
  arrivals.add(["two"])
  expect(arrivals.next(filmOf("one", "two"), false)).toEqual({ from: 24, to: 47 })
  arrivals.add(["new"])
  expect(arrivals.next(filmOf("new", "one", "two"), true)).toEqual({ to: 71 })
  arrivals.ended()
  expect(arrivals.next(filmOf("new", "one", "two"), false)).toEqual({ from: 0, to: 23 })
})

it("leaves a person where they stopped, until they want to go on", () => {
  const arrivals = shotArrivals()
  arrivals.add(["two"])
  arrivals.next(filmOf("one", "two"), false)
  arrivals.stay()
  arrivals.add(["one"])
  expect(arrivals.next(filmOf("one", "two"), false)).toBeNull()
  arrivals.follow()
  arrivals.add(["three"])
  expect(arrivals.next(filmOf("one"), false)).toBeNull()
  expect(arrivals.next(filmOf("one", "three"), false)).toEqual({ from: 24, to: 47 })
})
