import { expect, it } from "vitest"
import { sampleShot } from "../testing/sample-film.js"
import { paceOf } from "./pace.js"

const quality = { width: 1920, height: 1080, passes: 32, codec: "avc1.640033", bitsPerPixel: 0.35 }
const [light, heavy] = [sampleShot({ id: "light" }), sampleShot({ id: "heavy" })]

it("says nothing before it has seen a frame drawn, and no time when all is kept", () => {
  const pace = paceOf()
  expect(pace.secondsFor([{ shot: light, drawn: 48, share: 1 }], quality)).toBeNull()
  expect(pace.secondsFor([], quality)).toBe(0)
})

it("counts what each frame took, and how much is left", () => {
  const pace = paceOf()
  pace.drew(light, { around: 10, drawing: 320, passes: 32, swift: false }, quality)
  const left = [{ shot: light, drawn: 100, share: 0.5 }]
  expect(pace.secondsFor(left, quality)).toBeCloseTo(16.5)
  expect(pace.secondsFor(left, { ...quality, passes: 8 })).toBeCloseTo(4.5)
  expect(pace.secondsFor(left, { ...quality, width: 960, height: 540 })).toBeCloseTo(4.125)
})

it("keeps slow shots apart from quick ones, and guesses the mean for one it has not seen", () => {
  const pace = paceOf()
  pace.drew(light, { around: 0, drawing: 320, passes: 32, swift: false }, quality)
  pace.drew(heavy, { around: 0, drawing: 3200, passes: 32, swift: false }, quality)
  const secondsOf = (id: string) => pace.secondsFor([{ shot: sampleShot({ id }), drawn: 10, share: 1 }], quality)!
  expect(secondsOf("light")).toBeCloseTo(3.2)
  expect(secondsOf("heavy")).toBeCloseTo(32)
  expect(secondsOf("new")).toBeCloseTo(17.6)
})

it("knows that still frames need fewer samples than asked", () => {
  const pace = paceOf()
  pace.drew(light, { around: 0, drawing: 80, passes: 8, swift: false }, quality)
  const left = [{ shot: light, drawn: 100, share: 1 }]
  expect(pace.secondsFor(left, quality)).toBeCloseTo(8)
  expect(pace.secondsFor(left, { ...quality, passes: 4 })).toBeCloseTo(4)
})

it("trusts what it measured at the same size over what it measured at another", () => {
  const pace = paceOf()
  const small = { ...quality, width: 960, height: 540 }
  pace.drew(light, { around: 0, drawing: 320, passes: 32, swift: false }, quality)
  pace.drew(light, { around: 0, drawing: 160, passes: 32, swift: false }, small)
  const left = [{ shot: light, drawn: 100, share: 1 }]
  expect(pace.secondsFor(left, small)).toBeCloseTo(16)
  expect(pace.secondsFor(left, quality)).toBeCloseTo(32)
})

it("knows that a frame with fast movement gets more samples than a quick look asks for", () => {
  const pace = paceOf()
  pace.drew(light, { around: 0, drawing: 320, passes: 32, swift: true }, { ...quality, passes: 8 })
  const secondsAt = (passes: number) => pace.secondsFor([{ shot: light, drawn: 100, share: 1 }], { ...quality, passes })
  expect([secondsAt(4), secondsAt(8), secondsAt(64)]).toEqual([4, 32, 64])
})

it("remembers when a fast frame was clean before the most samples", () => {
  const pace = paceOf()
  pace.drew(light, { around: 0, drawing: 320, passes: 32, swift: true }, { ...quality, passes: 64 })
  expect(pace.secondsFor([{ shot: light, drawn: 100, share: 1 }], { ...quality, passes: 64 })).toBe(32)
})
