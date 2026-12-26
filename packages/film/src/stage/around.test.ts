import { Box3, Matrix4, Vector3 } from "three"
import { describe, expect, it } from "vitest"
import { passing, type Side, sidesAround, sideSeen } from "./around.js"
import type { Cast } from "./set.js"

const cast = (high: number, reach: number) =>
  ({ reach, box: new Box3(new Vector3(-0.5, 0, -0.1), new Vector3(0.5, high, 0.1)) }) as Cast
const facing = (...turns: readonly number[]): Side[] =>
  turns.map((turn) => ({ cast: cast(1, 30), turn, place: new Matrix4() }))

describe("a thing with several photos", () => {
  it("shows the photo that faces the camera", () => {
    const sides = facing(0, 180)

    expect([0, 60, 120, 180, 300].map((from) => sideSeen(sides, from).side)).toEqual([0, 0, 1, 1, 0])
  })

  it("rests on each photo and hurries through the turn between two", () => {
    const steps = Array.from({ length: 101 }, (_, at) => passing(at / 100, 30 / 180))
    const speeds = steps.slice(1).map((step, at) => (step - steps[at]!) * 100)

    expect(steps[0]).toBe(0)
    expect(steps[100]).toBeCloseTo(1)
    expect(Math.min(...speeds)).toBeGreaterThan(0)
    expect(speeds[5]).toBeLessThan(0.6)
    expect(speeds[50]).toBeGreaterThan(2)
  })

  it("turns on without a jump, all the way around", () => {
    const sides = facing(0, 90, 200)
    const shown = Array.from({ length: 721 }, (_, half) => half / 2 - sideSeen(sides, half / 2).turned)

    for (const [at, now] of shown.slice(1).entries()) expect(now - shown[at]!).toBeLessThan(4)
    expect(shown[720]).toBeCloseTo(360)
  })

  it("makes every photo as tall as the first and stands them on one middle", () => {
    const [first, second] = sidesAround(cast(1, 30), [{ cast: cast(2, 30), turn: -180 }])
    const middle = new Vector3(0, 0.5, 0)

    expect(second!.turn).toBe(180)
    expect(new Vector3(0, 0.5, 0).applyMatrix4(first!.place).distanceTo(middle)).toBeCloseTo(0)
    expect(new Vector3(0, 1, 0).applyMatrix4(second!.place).distanceTo(middle)).toBeCloseTo(0)
    expect(new Vector3(0, 2, 0).applyMatrix4(second!.place).y).toBeCloseTo(1)
  })

  it("stands a photo taken from the right on the right", () => {
    const [, right] = sidesAround(cast(1, 30), [{ cast: cast(1, 30), turn: 90 }])
    const outward = new Vector3(0, 0.5, 1).applyMatrix4(right!.place)

    expect(outward.x).toBeCloseTo(1)
    expect(outward.z).toBeCloseTo(0)
  })

  it("turns toward the camera's side, less than the camera does", () => {
    const { turned } = sideSeen(facing(0, 90), 35)

    expect(turned).toBeGreaterThan(1)
    expect(turned).toBeLessThan(35)
  })
})
