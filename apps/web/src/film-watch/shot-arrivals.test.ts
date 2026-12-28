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

const oneByOne = (arrivals: ReturnType<typeof shotArrivals>, film: AnyFilm) => {
  for (const { id } of film.shots) {
    arrivals.add([id])
    arrivals.next(film, false)
    arrivals.ended()
  }
}

it("plays the whole film once when Aira has made every shot of it", () => {
  const [arrivals, film] = [shotArrivals(), filmOf("one", "two")]
  arrivals.turn("working", filmOf())
  oneByOne(arrivals, film)
  expect(arrivals.next(film, false)).toBeNull()
  arrivals.turn("done", film)
  arrivals.turn("done", film)
  expect(arrivals.next(film, true)).toBeNull()
  expect(arrivals.next(film, false)).toEqual({ from: 0, to: 47, whole: true })
  expect(arrivals.next(film, false)).toBeNull()
})

it("doesn't start over when the film just played in one go, or when the person stopped it", () => {
  const film = filmOf("one", "two")
  const inOneGo = shotArrivals()
  inOneGo.turn("working", null)
  inOneGo.add(["one", "two"])
  expect(inOneGo.next(film, false)).toEqual({ from: 0, to: 47 })
  inOneGo.ended()
  inOneGo.turn("done", film)
  expect(inOneGo.next(film, false)).toBeNull()

  const stopped = shotArrivals()
  stopped.turn("working", null)
  oneByOne(stopped, film)
  stopped.stay()
  stopped.turn("done", film)
  expect(stopped.next(film, false)).toBeNull()
})

it("doesn't start over after a turn that was cut short, changed an old film, or made nothing", () => {
  const film = filmOf("one", "two")
  const cutShort = shotArrivals()
  cutShort.turn("working", null)
  oneByOne(cutShort, film)
  cutShort.turn("cut", film)
  expect(cutShort.next(film, false)).toBeNull()

  const changed = shotArrivals()
  changed.turn("working", film)
  oneByOne(changed, film)
  changed.turn("done", film)
  expect(changed.next(film, false)).toBeNull()

  const paused = shotArrivals()
  paused.turn("working", null)
  oneByOne(paused, film)
  paused.turn("done", film)
  paused.stay()
  paused.follow()
  paused.turn("working", film)
  oneByOne(paused, film)
  paused.turn("done", film)
  expect(paused.next(film, false)).toBeNull()

  const onlySaid = shotArrivals()
  onlySaid.turn("working", null)
  onlySaid.turn("done", null)
  expect(onlySaid.next(filmOf(), false)).toBeNull()
  oneByOne(onlySaid, film)
  expect(onlySaid.next(film, false)).toBeNull()
})
