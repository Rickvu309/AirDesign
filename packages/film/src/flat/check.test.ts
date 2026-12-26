import { expect, it } from "vitest"
import { checkShot } from "../film.js"
import { buttonAndCard } from "../testing/flat-film.js"
import { geistFace } from "../testing/laid-text.js"
import type { FlatShot } from "./shot.js"
import { hexOf } from "./hex.js"

const white = hexOf([255, 255, 255])
const blue = hexOf([26, 92, 255])

const [press, listed] = buttonAndCard(await geistFace())
const refusal = (shot: FlatShot) => {
  try {
    checkShot(shot)
    return null
  } catch (error) {
    return String(error)
  }
}

it("says what is wrong with a flat shot before anything is drawn", () => {
  const eyes = { x: 0, y: 0, w: 1920 }
  const odd = "wobbly" as "soft"
  expect([press, listed].map(refusal)).toEqual([null, null])
  expect(refusal({ ...press, beats: Infinity })).toContain("no length")
  expect(refusal({ ...press, camera: [{ at: 0, ...eyes, w: 0 }] })).toContain("sees nothing")
  expect(refusal({ ...press, camera: [{ at: 0, ...eyes, ease: odd }] })).toContain("unknown feel")
  expect(refusal({ ...press, motion: { send: [{ keys: [{ at: 0, x: NaN }] }] } })).toContain("moves send")
  expect(refusal({ ...press, motion: { send: [{ keys: [{ at: 0, x: 1, ease: odd }] }] } })).toContain("unknown feel")
  expect(refusal({ ...listed, same: { ...listed.same!, beats: 9 } })).toContain("longer than it lasts")
  const ground = { kind: "moving", look: "plain", colors: [white] } as const
  const turn = { at: 1, beats: 1, colors: [blue] } as const
  expect(refusal({ ...press, ground: { ...ground, turns: [turn] } })).toBeNull()
  expect(refusal({ ...press, ground: { ...ground, colors: [] } })).toContain("too few colours")
  expect(refusal({ ...press, ground: { ...ground, colors: [`${blue}80`] } })).toContain("unknown colour")
  expect(refusal({ ...press, ground: { ...ground, turns: [{ ...turn, beats: 0 }] } })).toContain("no time")
  expect(refusal({ ...press, ground: { ...ground, waves: [{ at: 0, x: NaN, y: 0 }] } })).toContain("no number")
})
