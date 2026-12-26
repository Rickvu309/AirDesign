import { Matrix4, Texture, Vector3 } from "three"
import { describe, expect, it } from "vitest"
import { averageOf, groundAt } from "./colours.js"
import { fallenAt, liftedBy, placedAt, turnedAt } from "./fall.js"
import { exposedAt, focusedAt, heldBy, hunted } from "./hand.js"
import { sheetOf } from "./land.js"
import { planOf } from "./plan.js"
import { postOf } from "./post.js"

const [metre, tall] = [0.16, 1.25]
const spot = new Vector3(0, -0.24, -2)
const sun = new Vector3(0.8, 0.6, 0)
const footAt = (since: number) => placedAt(new Matrix4(), spot, new Vector3(1, 0, 0), sun, fallenAt(since, metre, tall))
const under = (since: number) => {
  const foot = spot.clone().applyMatrix4(footAt(since))
  const down = (foot.y - spot.y) / sun.y
  return { foot, shadow: foot.clone().addScaledVector(sun, -down) }
}

describe("a product that lands from above", () => {
  it("falls faster and faster, and stands on its spot at the landing", () => {
    const highs = [-0.4, -0.3, -0.2, -0.1, 0].map((since) => under(since).foot.y - spot.y)
    const steps = highs.slice(1).map((high, at) => highs[at]! - high)
    steps.slice(1).forEach((step, at) => expect(step).toBeGreaterThan(steps[at]!))
    expect(under(0).foot.distanceTo(spot)).toBeLessThan(1e-6)
    expect(fallenAt(3, metre, tall).high).toBe(0)
  })

  it("sends its shadow ahead: it slides in, waits beside the spot, and is met by the product", () => {
    const beside = (since: number) => under(since).shadow.distanceTo(spot)
    expect(beside(-3)).toBeGreaterThan(tall * 1.5)
    expect(beside(-1.2)).toBeCloseTo(beside(-0.8), 1)
    expect(beside(-1)).toBeLessThan(tall * 0.51)
    expect(beside(0)).toBeLessThan(1e-6)
  })
})

describe("where a falling product is", () => {
  it("is the same for its body, its shadow and its light, and a small one falls from close by", () => {
    const falling = fallenAt(-0.4, metre, tall)
    const foot = spot.clone().applyMatrix4(placedAt(new Matrix4(), spot, new Vector3(1, 0, 0), sun, falling))
    expect(foot.sub(spot).distanceTo(liftedBy(sun, falling))).toBeLessThan(0.02 * tall)
    expect(fallenAt(-5, 5, tall).high).toBeLessThan(tall * 2.5)
  })
})

describe("a product that turns", () => {
  it("starts turned away, arrives facing the camera, and stays on its spot", () => {
    const { turns } = planOf({ turns: "4 2 -30" })
    expect([3, 4, 5, 6, 9].map((beat) => Math.round(turnedAt(beat, turns)) + 0)).toEqual([-30, -30, -15, 0, 0])
    expect(turnedAt(3, planOf({}).turns)).toBe(0)
    const turned = placedAt(new Matrix4(), spot, new Vector3(1, 0, 0), sun, { high: 0, ahead: 0, lean: 0, turn: -30 })
    expect(spot.clone().applyMatrix4(turned).distanceTo(spot)).toBeLessThan(1e-9)
  })
})

describe("a camera held in a hand", () => {
  const sight = { eye: new Vector3(), look: new Vector3(0, 0, -2), mm: 28 }
  const held = (much: number, since = -9, time = 1.3) => heldBy(sight, metre, { time, since, speed: 1.2, much })

  it("never rests, stays close to its path, and is still when nobody holds it", () => {
    expect(held(0).look.distanceTo(sight.look)).toBeLessThan(1e-6)
    expect(held(1).look.distanceTo(held(1, -9, 1.4).look)).toBeGreaterThan(1e-3)
    for (let time = 0; time < 8; time += 0.1) {
      expect(held(1, -9, time).eye.length()).toBeLessThan(0.06 * metre)
      expect(held(1, -9, time).look.angleTo(sight.look)).toBeLessThan(0.03)
    }
  })

  it("is held the same when nothing ever lands", () => {
    expect(held(1, Infinity).look.distanceTo(held(1).look)).toBeLessThan(1e-9)
  })

  it("jumps at the landing and finds its focus late, past the product and back", () => {
    expect(held(1, 0.1).look.distanceTo(held(1).look)).toBeGreaterThan(0.01)
    expect(focusedAt(4, 2, 0.3)).toBe(4)
    expect(Math.min(...[0.6, 0.7, 0.8, 0.9].map((since) => focusedAt(4, 2, since)))).toBeLessThan(1.9)
    expect(focusedAt(4, 2, 1.2)).toBe(2)
    expect([hunted(-1), hunted(2)]).toEqual([0, 0])
    expect(hunted(0.4)).toBeGreaterThan(0.9)
    expect(exposedAt(0, -4, 1)).toBeGreaterThan(1.15)
    expect(exposedAt(6, -4, 1)).toBeCloseTo(1, 3)
  })
})

describe("numbers that make no sense", () => {
  const finite = (...all: Vector3[]) => all.every((each) => each.toArray().every(Number.isFinite))

  it("still give a place to stand, a sun above the ground and a camera that looks somewhere", () => {
    for (const props of [
      { depths: "0 0", spot: "0 0 0", sun: "0 180", shade: "0 0 0", up: "0 0 1", tall: -4 },
      { depths: "-5 -1", spot: "1 4 9", sun: "0 -90", shade: "1 1 -3", up: "0 0 0", tall: 1e9 },
    ]) {
      const { near, far, spot: at, sun: light, shade, up, ahead, right } = planOf(props)
      expect(far).toBeGreaterThan(near)
      expect(near).toBeGreaterThan(0)
      expect(finite(at, light.toward, up, ahead, right)).toBe(true)
      expect(at.y).toBeLessThan(0)
      expect(light.toward.y).toBeGreaterThan(0.1)
      expect(shade.cool).toBeGreaterThan(0)
      expect(ahead.length() * right.length()).toBeCloseTo(1, 6)
    }
  })

  it("leave out views that can't be read, or that share a moment", () => {
    const { views } = planOf({ view1: "0 0 0 0 0 0 -9", view2: "0.5 1 0 0 0 0 -9 30", view3: "0.5 2 0 0 0 0 -9 30" })
    expect(views.map(({ at }) => at)).toEqual([0.5])
    const [stuck] = planOf({ view1: "0 1 1 1 1 1 1 30" }).views
    expect(stuck.eye.distanceTo(stuck.look)).toBeGreaterThan(0.1)
  })
})

describe("what a photo gives to the things around the product", () => {
  const picture = {
    width: 2,
    height: 2,
    data: Uint8ClampedArray.from([0, 0, 255, 255, 0, 0, 255, 0, 200, 0, 0, 255, 200, 0, 0, 255]),
  }

  it("colours the dust as the ground at the spot, and the glow as the product where it is solid", () => {
    expect(groundAt(picture, planOf({ spot: "0 -3 -3" })).b).toBe(0)
    expect(groundAt(picture, planOf({ spot: "0 -3 -3" })).r).toBeGreaterThan(0.5)
    expect(averageOf(picture).r).toBeGreaterThan(averageOf(picture).b)
  })

  it("stands a near post on the ground only where one is asked for", () => {
    const photo = new Texture()
    expect(postOf(planOf({}), photo)).toBeNull()
    const post = postOf(planOf({ tall: 1.25, spot: "0 -1.5 -5", post: "0.5 -0.7 0.1 0.4 0.01 0.4 0.7" }), photo)!
    post.geometry.computeBoundingBox()
    expect(post.position.y + post.geometry.boundingBox!.min.y).toBeCloseTo(-1.5, 6)
    expect(post.position.x).toBeCloseTo(0.5, 6)
  })

  it("draws even ground with a few large faces and keeps every edge fine", () => {
    const [wide, high] = [41, 21]
    const land = (edge: number) => ({
      wide,
      high,
      far: new Float32Array(wide * high).map((_, at) => (at % wide < 18 ? edge : 8)),
    })
    const faces = (edge: number) => sheetOf(land(edge), planOf({}), true).getIndex()!.count / 6
    expect(faces(8)).toBe(50)
    expect(faces(4)).toBe(45 + 5 * 12)
  })
})
