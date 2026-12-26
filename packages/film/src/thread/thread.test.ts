import { describe, expect, it } from "vitest"
import type { Shot } from "../film.js"
import { radians } from "../pose/numbers.js"
import { sampleShot } from "../testing/sample-film.js"
import { cameraOf, fieldOf } from "./camera.js"
import { motionOf } from "./motion.js"
import { beatsOf, planOf } from "./plan.js"
import { stepsAlong, strandsIn, weaverOf } from "./strands.js"

type Props = NonNullable<Shot["set"]>["props"]
const threadShot = (props: Props = {}, beats = 19): Shot => sampleShot({ beats, set: { name: "thread", props } })

const second = 131 / 60
const shoe = { half: 13.2, tall: 15.5 }
const bottle = { half: 3, tall: 18 }
const shapes = [16 / 9, 9 / 16]

function woven(body: typeof shoe, ratio: number) {
  const shot = threadShot({ many: 200 })
  const times = beatsOf(shot)
  const field = fieldOf(body, ratio)
  const strands = strandsIn(planOf(shot), times, body, field)
  return { ...weaverOf(strands, body, motionOf(times, second), second), strands, times, field }
}

describe("what a shot says about its threads", () => {
  it("is red wool with no lace until the shot says more", () => {
    const plan = planOf(threadShot())
    expect(plan.colors).toHaveLength(4)
    expect(plan).toMatchObject({ lace: null, lean: null })
    expect(planOf(threadShot({ colors: "Lorem ipsum", many: "Lorem", laceFrom: "Lorem", laceTo: "ipsum" }))).toEqual(
      plan,
    )
  })

  it("takes colours by name, and a lace only with both of its ends", () => {
    expect(planOf(threadShot({ colors: "navy and rgb(1, 2, 3)" })).colors).toEqual(["navy", "rgb(1, 2, 3)"])
    expect(planOf(threadShot({ laceFrom: "0.4 0.2" })).lace).toBeNull()
    expect(planOf(threadShot({ lace: "gold", laceFrom: "0.4 0.2", laceTo: "0.5, 1.4" })).lace).toEqual({
      color: "gold",
      from: [0.4, 0.2],
      to: [0.5, 1],
    })
  })
})

describe("when things happen", () => {
  it("parts the threads, then the product comes through, then the lace is pulled, in a shot of any length", () => {
    for (const beats of [2, 4, 8, 19, 32])
      for (const through of [undefined, 0, beats]) {
        const at = beatsOf(threadShot(through === undefined ? {} : { through, pull: 0 }, beats))
        expect(at.first).toBeGreaterThan(0)
        expect(at.parts).toEqual(at.parts.toSorted((a, b) => a - b))
        expect(at.parts.at(-1)).toBeLessThan(at.through)
        expect(at.pull).toBeGreaterThan(at.through)
      }
  })

  it("parts the first threads on whole beats, and pulls the lace before the shot is over", () => {
    for (const through of [10, 10.5, 11, 12])
      expect(beatsOf(threadShot({ through })).parts.slice(0, 4).every(Number.isInteger)).toBe(true)
    for (const at of beatsOf(threadShot({}, 12)).parts) expect(Number.isInteger(at * 4)).toBe(true)
    for (const beats of [2, 4, 12])
      expect(beatsOf(threadShot({ through: 10.5, pull: 16 }, beats)).pull).toBeLessThan(beats)
  })

  it("moves the camera without a jump, also in a short shot", () => {
    for (const beats of [4, 8, 19]) {
      const eye = cameraOf(beatsOf(threadShot({}, beats)), fieldOf(shoe, 16 / 9), null, 16 / 9, 1)
      const places = Array.from({ length: beats * 24 }, (_, at) => eye(at / 24).at)
      const steps = places.slice(1).map((place, at) => place.distanceTo(places[at]!))
      expect(Math.max(...steps)).toBeLessThan(60 / beats)
    }
  })
})

describe("the threads", () => {
  it("leave the product free once they have parted", () => {
    for (const body of [shoe, bottle]) {
      const { weave, line, strands, times } = woven(body, 16 / 9)
      weave(times.through + 4)
      const row = line.length / strands.length
      const inside = strands.filter(({ z }, index) => {
        if (z < 0 || z > 4) return false
        for (let at = index * row; at < (index + 1) * row; at += 4)
          if (Math.hypot(line[at]! / body.half, (line[at + 1]! * 2) / body.tall) < 0.6) return true
        return false
      })
      expect(inside).toEqual([])
    }
  })

  it("reach past the top, the bottom and both sides of every shape of film", () => {
    for (const body of [shoe, bottle])
      for (const ratio of shapes) {
        const { line, field, times, weave, strands } = woven(body, ratio)
        const eye = cameraOf(times, field, null, ratio, 1)(18)
        weave(18)
        const high = eye.at.z * Math.tan((eye.degrees * radians) / 2)
        const row = line.length / strands.length
        const short = strands.filter(
          (_, at) => line[at * row + 1]! < high + eye.at.y || line[(at + 1) * row - 3]! > eye.at.y - high,
        )
        expect(short).toEqual([])
        const across = strands.map((_, at) => line[at * row + Math.floor(row / 8) * 4]!)
        expect(Math.max(...across)).toBeGreaterThan(high * ratio)
        expect(Math.min(...across)).toBeLessThan(-high * ratio)
      }
  })

  it("keep their twist in a tall film, with no more threads than a wide one has", () => {
    const [wide, tall] = [woven(shoe, 16 / 9), woven(shoe, 9 / 16)]
    const gap = ({ strands, field }: typeof wide) => Math.max(19, field.top) / stepsAlong(strands[0]!)
    expect(gap(tall)).toBeCloseTo(gap(wide), 2)
    expect(tall.strands.length).toBeLessThanOrEqual(wide.strands.length)
  })

  it("stand the same at a beat whatever was drawn before it", () => {
    const [one, other] = [woven(shoe, 1), woven(shoe, 1)]
    for (const beat of [2, 14, 7]) one.weave(beat)
    other.weave(7)
    expect(one.line).toEqual(other.line)
  })
})
