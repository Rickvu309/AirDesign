import { expect, it } from "vitest"
import { sampleActor, sampleShot } from "../testing/sample-film.js"
import { lightOf } from "./daylight.js"

const beats = (frame: number) => frame / 10

it("moves the sun over the length of a shot, and no further", () => {
  const { lamp } = lightOf(sampleShot({ beats: 4, light: { az: 0, el: 30, hard: 1, sweep: 90 } }), beats)
  const [start, end, after] = [0, 40, 80].map((frame) => lamp.toward(frame))
  expect(start!.x).toBeCloseTo(0)
  expect(end!.z).toBeCloseTo(0)
  expect(end!.y).toBeCloseTo(start!.y)
  expect(after!.distanceTo(end!)).toBeCloseTo(0)
})

it("lets hard light through a window, but not on a crowd", () => {
  const open = (shot: Parameters<typeof lightOf>[0]) => lightOf(shot, beats).window(0).open
  const light = { az: 0, el: 30, hard: 1 }
  expect(open(sampleShot({ light }))).toBe(1)
  expect(open(sampleShot({ light: { ...light, hard: 0.5 } }))).toBe(0)
  const { clone } = sampleActor()
  expect(open(sampleShot({ light, actors: [sampleActor({ clone: { ...clone, how: "ring", n: 9 } })] }))).toBe(0)
  expect(open(sampleShot({ light: { ...light, window: 0 } }))).toBe(0)
})
