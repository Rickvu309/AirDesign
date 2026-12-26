import { Box3, Matrix4, Vector3 } from "three"
import { describe, expect, it } from "vitest"
import { framesIn } from "../film.js"
import { sampleShot } from "../testing/sample-film.js"
import { fallOf } from "./fall.js"
import { splitting } from "./split.js"
import { beatsOf, thingOf } from "./thing.js"

const tempo = { bpm: 124, fps: 24 }
const lasting = (beats: number) => beatsOf(sampleShot({ beats }), tempo)
const boxed = (wide: number, high: number) =>
  thingOf({ box: new Box3(new Vector3(-0.2, -0.1, -0.2), new Vector3(wide - 0.2, high - 0.1, 0.2)) })

describe("one thing that doubles", () => {
  it("cuts to the fall on a whole frame, and leaves it time to land", () => {
    for (const beats of [4, 6, 8, 12, 16, 32]) {
      const { wave, splits, second } = lasting(beats)
      expect(framesIn(tempo, wave) % 1).toBeCloseTo(0, 6)
      expect((beats - wave) / second).toBeGreaterThan(1.5)
      expect(splits.every((at) => at < wave)).toBe(true)
      if (beats >= 6) expect(splits.length).toBeGreaterThan(5)
    }
    expect(lasting(8).splits).toEqual([1, 2, 2.5, 2.75, 3, 3.125, 3.25, 3.375, 3.5, 3.625])
    expect(lasting(16).splits.slice(0, 3)).toEqual([2, 4, 5])
  })

  it("lets each copy leave from the one it is a copy of, around the middle of the thing", () => {
    const beats = lasting(8)
    const { pose } = splitting(boxed(1.2, 0.8), beats, 16 / 9)
    const at = (beat: number) => {
      const found: Vector3[] = []
      pose(beat, true, (place: Matrix4) => found.push(new Vector3(0.4, 0.3, 0).applyMatrix4(place).setY(0)))
      return found
    }
    expect(at(0.5)).toHaveLength(1)
    expect(at(0.5)[0]!.length()).toBeCloseTo(0, 5)
    for (const [doubling, split] of beats.splits.entries()) {
      const [before, after] = [at(split - 1e-4), at(split + 1e-4)]
      expect(after).toHaveLength(2 ** (doubling + 1))
      after.forEach((copy, index) => {
        expect(copy.distanceTo(before[index % before.length]!)).toBeLessThan(0.05)
      })
    }
  })

  it("fills the picture's own shape, also with a narrow thing", () => {
    const spread = (wide: number, high: number, ratio: number) => {
      const box = new Box3()
      const beats = lasting(8)
      splitting(boxed(wide, high), beats, ratio).pose(beats.wave - 0.01, true, (place) =>
        box.expandByPoint(new Vector3().setFromMatrixPosition(place)),
      )
      return (box.max.x - box.min.x) / (box.max.z - box.min.z)
    }
    for (const [wide, high] of [
      [1, 1],
      [0.5, 1.4],
      [1.6, 0.9],
    ] as const)
      for (const ratio of [16 / 9, 9 / 16]) {
        const shape = spread(wide, high, ratio) / ratio
        expect(shape).toBeGreaterThan(0.45)
        expect(shape).toBeLessThan(2.2)
      }
  })
})

describe("thousands that fall", () => {
  const lens = () => [0, 5, 10] as const
  const plan = { many: 400, seed: 5, seconds: 1.5, lens }
  const spot = new Float32Array(3)
  const turn = new Float32Array(4)

  it("fall the same way every time, and differently from another seed", () => {
    const ends = [plan, plan, { ...plan, seed: 6 }].map((each) => {
      const fall = fallOf(each)
      return Array.from({ length: 400 }, (_, index) => {
        fall.place(1.5, index, spot, turn)
        return [...spot, ...turn]
      })
    })
    expect(ends[0]).toEqual(ends[1])
    expect(ends[0]).not.toEqual(ends[2])
  })

  it("stay above the ground, out of the camera, and beside each other", () => {
    const fall = fallOf(plan)
    for (const seconds of [0, 0.5, 1, 1.5]) {
      const places = Array.from({ length: 400 }, (_, index) => {
        fall.place(seconds, index, spot, turn)
        expect(Math.hypot(...turn)).toBeCloseTo(1, 4)
        return new Vector3(...spot)
      })
      for (const place of places) {
        expect(place.y).toBeGreaterThan(0.99)
        expect(place.distanceTo(new Vector3(...lens()))).toBeGreaterThan(1.8)
      }
      const squeezed = places.filter((place, at) =>
        places.some((other, on) => on > at && other.distanceTo(place) < 1.5),
      )
      expect(squeezed.length).toBeLessThan(8)
    }
  })
})
