import { Euler, InstancedMesh, Matrix4, Vector3 } from "three"
import { describe, expect, it } from "vitest"
import type { Shot } from "../film.js"
import type { Front } from "../photo/front.js"
import { radians } from "../pose/numbers.js"
import { sampleShot } from "../testing/sample-film.js"
import { ballsOf, countsOf, floatOf } from "./balls.js"
import { type Body, cameraOf, fieldOf, viewsOf } from "./camera.js"
import { beatsOf, planOf } from "./plan.js"

type Props = NonNullable<Shot["set"]>["props"]
const bubbleShot = (props: Props = {}, beats = 17.5): Shot => sampleShot({ beats, set: { name: "bubbles", props } })

const second = 131 / 60
const bottle: Body = { half: 2.2, tall: 15 }
const shoe: Body = { half: 12.5, tall: 14.6 }
const flat: Front = (across, high) => ({ at: new Vector3(across, high, 1), out: new Vector3(0, 0, 1) })

function floating(body: Body, ratio: number) {
  const shot = bubbleShot({ many: 600 })
  const [plan, beats, field] = [planOf(shot), beatsOf(shot), fieldOf(body, ratio)]
  const views = viewsOf(beats, field)
  const balls = ballsOf(plan, beats, body, field, flat)
  const float = floatOf(balls, beats, body, field, plan, second)
  const counts = countsOf(balls)
  const meshes = counts.map((count) => new InstancedMesh(undefined, undefined, count)) as [InstancedMesh, InstancedMesh]
  const held = { at: new Vector3(), angles: new Euler(), lean: 0 }
  const at = (beat: number) => {
    float(meshes, beat, held, views.dropAt(beat))
    return meshes.flatMap((mesh) =>
      Array.from({ length: mesh.count }, (_, index) => {
        const place = new Matrix4()
        mesh.getMatrixAt(index, place)
        return { at: new Vector3().setFromMatrixPosition(place), wide: place.elements[0]! }
      }),
    )
  }
  return { at, beats, counts, balls, eye: cameraOf(beats, views, plan.drop, ratio, 1) }
}

describe("what a shot says about its bubbles", () => {
  it("is pink until the shot names a colour, and makes a dark and a pale one from a single colour", () => {
    expect(planOf(bubbleShot({ colors: "Lorem ipsum", many: "Lorem" }))).toEqual(planOf(bubbleShot()))
    const { deep, mid, pale } = planOf(bubbleShot({ colors: "teal" }))
    const light = [deep, mid, pale].map(({ r, g, b }) => r + g + b)
    expect(light).toEqual(light.toSorted((a, b) => a - b))
    expect(planOf(bubbleShot({ colors: "navy teal white" })).deep.getStyle()).toBe("rgb(0,0,128)")
  })
})

describe("when the drop bursts", () => {
  it("comes in, bursts, and lets the last bubble go, in a shot of any length", () => {
    expect(beatsOf(bubbleShot())).toMatchObject({ burst: 8, last: 15 })
    for (const beats of [2, 4, 8, 17.5, 32])
      for (const props of [{}, { burst: 0, last: 0 }, { burst: 99, last: 99 }]) {
        const at = beatsOf(bubbleShot(props, beats))
        expect(at.come).toBeGreaterThan(0)
        expect(at.burst).toBeGreaterThan(at.come)
        expect(at.burst).toBeLessThan(beats)
        expect(at.last).toBeGreaterThan(at.burst)
      }
  })

  it("moves the camera without a jump, also in a short shot", () => {
    for (const beats of [4, 8, 17.5]) {
      const { eyeAt } = viewsOf(beatsOf(bubbleShot({}, beats)), fieldOf(bottle, 16 / 9))
      const far = Array.from({ length: beats * 24 }, (_, at) => eyeAt(at / 24).far)
      const steps = far.slice(1).map((value, at) => Math.abs(value - far[at]!))
      expect(Math.max(...steps)).toBeLessThan(60 / beats)
    }
  })
})

describe("the bubbles", () => {
  it("fill the count they were given at every beat", () => {
    const { counts, balls } = floating(bottle, 16 / 9)
    const { free, stuck, spray } = balls
    expect(counts[0] + counts[1]).toBe(free.length + stuck.length + spray.length + 1)
  })

  it("leave the front of the product free at the end", () => {
    for (const body of [bottle, shoe]) {
      const { at, balls } = floating(body, 16 / 9)
      const free = at(17).filter(({ wide }) => balls.free.some((one) => Math.abs(one.wide - wide) < 1e-6))
      const over = free.filter(
        ({ at: { x, y, z } }) => z > 3 && Math.abs(x) < body.half * 0.8 && Math.abs(y) < body.tall * 0.4,
      )
      expect(over).toEqual([])
    }
  })

  it("drift without a jump from one picture to the next, but for the burst and the way back to the bottom", () => {
    for (const body of [bottle, { half: 5, tall: 15 }, shoe]) {
      const { at, beats, balls } = floating(body, 16 / 9)
      const count = balls.free.length
      const looks = Array.from({ length: 180 }, (_, frame) => at(frame / 11))
      const jumps = looks.slice(1).flatMap((now, before) =>
        now.filter(({ at: { x, y, z }, wide }, index) => {
          const old = looks[before]![index]!
          const burst = Math.abs((before + 1) / 11 - beats.burst) < 1.5
          const shown = Math.abs(y) < 9 && Math.abs(old.at.y) < 9 && wide > 0.02 && old.wide > 0.02
          return index < count && !burst && shown && Math.hypot(x - old.at.x, y - old.at.y, z - old.at.z) > 1.2
        }),
      )
      expect(jumps).toHaveLength(0)
    }
  })

  it("lets the last bubble climb inside the picture beside a wide product", () => {
    const { at, eye, beats } = floating(shoe, 16 / 9)
    const beat = beats.last - 1.2
    const { at: from, degrees } = eye(beat)
    const last = at(beat).at(-1)!
    expect(last.wide).toBeGreaterThan(0.3)
    expect(Math.abs(last.at.x)).toBeLessThan((from.z - last.at.z) * Math.tan((degrees * radians) / 2) * (16 / 9))
  })

  it("reach the edges of every shape of film", () => {
    for (const body of [bottle, shoe])
      for (const ratio of [16 / 9, 1, 9 / 16]) {
        const { at, eye } = floating(body, ratio)
        const { at: from, degrees } = eye(17)
        const high = from.z * Math.tan((degrees * radians) / 2)
        const places = at(17).map((ball) => ball.at)
        expect(Math.max(...places.map(({ y }) => y))).toBeGreaterThan(high)
        expect(Math.min(...places.map(({ y }) => y))).toBeLessThan(-high)
        expect(Math.max(...places.map(({ x }) => x))).toBeGreaterThan(high * ratio)
        expect(Math.min(...places.map(({ x }) => x))).toBeLessThan(-high * ratio)
      }
  })

  it("stand the same at a beat whatever was drawn before it", () => {
    const [one, other] = [floating(shoe, 1), floating(shoe, 1)]
    for (const beat of [2, 14, 8.2]) one.at(beat)
    expect(one.at(9)).toEqual(other.at(9))
  })
})
