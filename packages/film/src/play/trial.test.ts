import { expect, it } from "vitest"
import type { FlatShot } from "../flat/shot.js"
import { asPlayed } from "../film.js"
import { layer } from "../testing/flat-film.js"
import { sampleFilm } from "../testing/sample-film.js"
import { trialOf } from "./trial.js"

const shot = (id: string, more: Partial<FlatShot> = {}): FlatShot => ({
  id,
  beats: 4,
  size: { w: 100, h: 50 },
  ground: null,
  motion: {},
  camera: [],
  layers: [layer(`${id}-card`, [0, 0, 10, 10])],
  ...more,
})

it("shows a changed shot in its own place and in the shot that carries it on, and nowhere else", () => {
  const same = { pairs: [{ from: "one-card", to: "two-card" }], beats: 1, ease: "even" } as const
  const shots = [shot("one"), shot("two", { same }), shot("three")] as const
  const film = { ...sampleFilm(), shots }
  const moved = { ...shots[0], layers: [layer("one-card", [50, 0, 10, 10])] }
  const trial = trialOf(film, moved)
  const seen = shots.map((each) => trial.shownFor(asPlayed(film, each)) as FlatShot | null)
  expect(seen[0]?.layers).toEqual(moved.layers)
  expect(seen[1]?.layers).toEqual(shots[1].layers)
  expect(seen[1]?.before?.layers).toEqual(moved.layers)
  expect(seen[2]).toBeNull()
  expect(trial.shownFor(asPlayed(film, shots[1]))).toBe(seen[1])
})

it("goes on when somebody changes another shot, and ends when its own shot changes", () => {
  const [one, two] = [shot("one"), shot("two")]
  const film = { ...sampleFilm(), shots: [one, two] as const }
  const trial = trialOf(film, { ...one, beats: 8 })
  const other = { ...film, shots: [one, { ...two, beats: 2 }] as const }
  expect(trial.after(film, other)?.shownFor(one)?.beats).toBe(8)
  expect(trial.after(film, { ...film, shots: [{ ...one, beats: 6 }, two] })).toBeNull()
  expect(trial.after(film, { ...film, shots: [two] })).toBeNull()
})
