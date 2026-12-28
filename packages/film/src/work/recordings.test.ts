import { expect, it } from "vitest"
import type { FlatShot } from "../flat/shot.js"
import { layer } from "../testing/flat-film.js"
import { rollsIn } from "./recordings.js"

const paint = (asset: string) => ({ kind: "image", asset, fit: "fill", opacity: 1 }) as const
const shotOf = (id: string, more: Partial<FlatShot> = {}): FlatShot => ({
  id,
  beats: 4,
  size: { w: 1920, h: 1080 },
  ground: null,
  layers: [layer("screen", [0, 0, 100, 100], { fills: [paint("clip"), paint("photo")] })],
  motion: {},
  camera: [],
  ...more,
})
const join = { how: "fade", beats: 1, ease: "even" } as const
const movies = new Map([["clip", true]])

it("gives each shot's recording its own screen and clock, and leaves photos alone", () => {
  const asked = shotOf("two", { join, before: shotOf("one", { beats: 6 }), next: shotOf("three", { join }) })
  const { shot, rolls } = rollsIn(asked, movies)
  const assets = [shot, shot.before!, shot.next!].map(({ layers }) =>
    layers[0]!.fills.map((fill) => (fill.kind === "image" ? fill.asset : "")),
  )
  expect(new Set(assets.map(([clip]) => clip)).size).toBe(3)
  expect(assets.map(([, photo]) => photo)).toEqual(["photo", "photo", "photo"])
  expect(assets.map(([clip]) => rolls.get(clip!)!.starts)).toEqual([0, -6, 4])
})

it("reads a neighbour's recording only while the join or what is carried over shows it", () => {
  const shownAt = (more: Partial<FlatShot>) => {
    const rolls = [...rollsIn(shotOf("own", more), movies).rolls.values()]
    return [0, 0.4, 1, 3.4, 3.6].map((beat) => rolls[1]!.shows(beat))
  }
  expect(shownAt({ join, before: shotOf("old") })).toEqual([true, true, false, false, false])
  expect(shownAt({ same: { pairs: [], beats: 2, ease: "soft" }, before: shotOf("old") })).toEqual([
    true,
    true,
    true,
    false,
    false,
  ])
  expect(shownAt({ next: shotOf("new", { join }) })).toEqual([false, false, false, false, true])
})

it("changes nothing when no picture is a recording", () => {
  const asked = shotOf("own", { before: shotOf("old") })
  expect(rollsIn(asked, new Map())).toEqual({ shot: asked, rolls: new Map() })
})
