import { BoxGeometry, type BufferGeometry, Vector3 } from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { describe, expect, it } from "vitest"
import { depthsIn } from "./depth.js"
import { behindOf } from "./filled.js"
import { sightAt } from "./flight.js"
import { bordered, levelAround, sheetOf } from "./land.js"
import { planOf } from "./plan.js"
import { standAt } from "./standing.js"

const [wide, high] = [48, 27]
const plain = planOf({ lens: 0.8, tall: 1.25, spot: "0 -1.5 -6", depths: "0.5 200" })
const rayDown = (row: number) => ((row + 0.5) / high - 0.5) * (high / wide / plain.lens)

const field = (bump: (at: number) => number = () => 1) => ({
  wide,
  high,
  far: Float32Array.from({ length: wide * high }, (_, at) => {
    const down = rayDown(Math.floor(at / wide))
    return (down > 0.02 ? 1.5 / down : 200) * bump(at)
  }),
})

const placesIn = (mesh: BufferGeometry) => {
  const places = mesh.getAttribute("position")
  return Array.from({ length: places.count }, (_, at) => new Vector3().fromBufferAttribute(places, at))
}

const wedge = (rise: number) => {
  const mesh = new BoxGeometry(2, 0.8, 0.4, 60, 12, 2)
  const places = mesh.getAttribute("position")
  for (let at = 0; at < places.count; at++) places.setY(at, places.getY(at) + rise * (1 - places.getX(at)))
  return mesh
}

const underside = (mesh: BufferGeometry, place: ReturnType<typeof standAt>["place"]) => {
  const lows = [Infinity, Infinity]
  for (const point of placesIn(mesh)) {
    const end = Math.abs(point.x) < 0.7 ? -1 : point.x < 0 ? 0 : 1
    if (end >= 0) lows[end] = Math.min(lows[end]!, point.clone().applyMatrix4(place).y)
  }
  return lows
}

describe("a photo of a place, as plain data", () => {
  it("reads numbers from short words, and keeps to usual ones where a word is broken", () => {
    const plan = planOf({
      tall: 2.5,
      spot: "1 -2 -8",
      view1: "0 0 0 0 0 0 -9 30",
      view2: "1 2 0 0 0 0 -9 50",
      sun: "east",
    })
    expect(plan.spot.toArray()).toEqual([0.5, -1, -4])
    expect(plan.views.map(({ at, mm }) => [at, mm])).toEqual([
      [0, 30],
      [1, 50],
    ])
    expect(plan.sun.toward.toArray()).toEqual(planOf({}).sun.toward.toArray())
    expect(planOf({ spot: "1 2" }).spot.z).toBeLessThan(0)
  })

  it("reads depth in fine steps where the picture has them, and from plain grey where it has not", () => {
    const read = (...pixel: number[]) =>
      depthsIn({ width: 1, height: 1, data: Uint8ClampedArray.from([...pixel, 255]) }, { near: 0.5, far: 200 })
    expect(read(255, 255, 255).far[0]).toBeCloseTo(0.5, 5)
    expect(read(0, 0, 0).far[0]).toBeCloseTo(200, 3)
    expect(read(128, 128, 128).lit[0]).toBe(1)
    expect(read(128, 10, 51).lit[0]).toBeCloseTo(0.2, 5)
    expect(read(128, 10, 51).far[0]! / read(128, 11, 51).far[0]!).toBeGreaterThan(1)
  })

  it("reads a huge depth picture in coarser steps, never mixing neighbors", () => {
    const data = Uint8ClampedArray.from({ length: 3202 * 4 }, (_, at) => (at % 8 < 4 ? 255 : 0))
    const { wide, far } = depthsIn({ width: 3202, height: 1, data }, { near: 0.5, far: 200 })
    expect([wide, far.length]).toEqual([1068, 1068])
    for (const depth of far) expect(Math.min(Math.abs(depth - 0.5), Math.abs(depth - 200))).toBeLessThan(0.01)
  })

  it("flies through every view and comes to rest at the last", () => {
    const { views } = planOf({ view1: "0 2 0 0 5 0 -9 60", view2: "0.5 1 0.4 0 1 0 -9 40", view3: "1 0 0 0 0 0 -9 28" })
    for (const { at, eye, mm } of views) {
      expect(sightAt(views, at).eye.distanceTo(eye)).toBeLessThan(1e-6)
      expect(sightAt(views, at).mm).toBeCloseTo(mm, 6)
    }
    const speed = (time: number) => sightAt(views, time).eye.distanceTo(sightAt(views, time + 0.01).eye)
    expect(speed(0.99)).toBeLessThan(speed(0.5) / 10)
  })
})

describe("the land in a photo", () => {
  it("is level where the product stands, and stays as it was elsewhere", () => {
    const rough = field((at) => 1 + 0.004 * Math.sin(at))
    const flat = levelAround(rough, plain, plain.spot, 3)
    const near = placesIn(sheetOf({ ...rough, far: flat }, plain, true)).filter(
      (point) => Math.hypot(point.x - plain.spot.x, point.z - plain.spot.z) < 2,
    )
    expect(near.length).toBeGreaterThan(20)
    for (const { y } of near) expect(Math.abs(y + 1.5)).toBeLessThan(0.007)
    expect(flat.slice(0, wide * 10)).toEqual(rough.far.slice(0, wide * 10))
  })

  it("goes on past the photo's edges on the same ground, and tears where one thing stands before another", () => {
    const land = bordered(field(), plain, plain.spot.y)
    const places = placesIn(sheetOf(land, plain, true))
    const below = places.slice(-land.wide)
    for (const { y } of below) expect(y).toBeCloseTo(-1.5, 3)
    const faces = (torn: boolean) => {
      const post = field((at) => (at % wide === 20 ? 0.5 : 1))
      return sheetOf(post, plain, torn).getIndex()!.count
    }
    expect(faces(true)).toBeLessThan(faces(false))
  })

  it("hides behind near things only what is at least as far", () => {
    const post = field((at) => (at % wide > 18 && at % wide < 22 ? 0.4 : 1))
    const { far, colours } = behindOf(post, new Uint8ClampedArray(wide * high * 4).fill(90))
    far.forEach((own, at) => expect(own).toBeGreaterThan(post.far[at]!))
    const middle = (high - 3) * wide + 20
    expect(far[middle]! / post.far[middle]!).toBeGreaterThan(2)
    expect(colours[middle * 4]).toBe(90)
  })
})

describe("a product standing in a photo", () => {
  it("is as tall as asked, with its foot on the spot", () => {
    const mesh = new BoxGeometry(0.5, 1, 0.3, 8, 8, 2)
    const { place, half } = standAt({ meshes: [mesh] }, plain.spot, new Vector3(0, 0, 0), 1.25)
    const points = placesIn(mesh).map((point) => point.applyMatrix4(place))
    const front = points.filter(({ z }) => z > plain.spot.z)
    expect(Math.abs(Math.min(...front.map(({ y }) => y)) + 1.5)).toBeLessThan(0.1)
    expect(Math.abs(Math.max(...points.map(({ y }) => y)) + 0.25)).toBeLessThan(0.1)
    expect(half).toBeCloseTo(0.3125, 3)
  })

  it("draws a contact spot where the eye sees each foot meet the ground", () => {
    const legs = [
      [-0.45, 0.16],
      [0, 0],
      [0.45, 0.12],
    ] as const
    const leg = new BoxGeometry(0.06, 1, 0.06, 2, 24, 2)
    const seat = new BoxGeometry(1, 0.1, 0.06, 40, 2, 2).translate(0, 1.1, 0)
    const mesh = mergeGeometries([seat, ...legs.map(([x, y]) => leg.clone().translate(x, y + 0.5, 0))])!
    const eye = new Vector3(0, 0, 0)
    const { place, touches } = standAt({ meshes: [mesh] }, plain.spot, eye, 0.83)
    const points = placesIn(mesh).map((point) => point.applyMatrix4(place))
    for (const side of [-1, 0, 1]) {
      const near = points.filter((point) => Math.sign(Math.round(point.x / 0.2)) === side)
      const foot = near.reduce((low, point) => (point.y < low.y ? point : low))
      const met = foot.clone().multiplyScalar(plain.spot.y / foot.y)
      const off = touches.filter(({ z }) => z > 0).map(({ x, y }) => Math.hypot(x - met.x, y - met.z))
      expect(Math.min(...off)).toBeLessThan(0.03)
    }
  })

  it("stands a tall corner, taken from above, on the ground from end to end when seen from low", () => {
    const mesh = new BoxGeometry(2, 4.8, 0.4, 60, 40, 2)
    const places = mesh.getAttribute("position")
    for (let at = 0; at < places.count; at++) {
      const [x, y] = [places.getX(at), places.getY(at)]
      places.setY(at, y + (Math.abs(x + 0.4) * 0.3 * (2.4 - y)) / 4.8)
    }
    const { place } = standAt({ meshes: [mesh] }, plain.spot, new Vector3(0, 0, 0), 6)
    for (const low of underside(mesh, place)) expect(Math.abs(low - plain.spot.y)).toBeLessThan(0.08)
  })

  it("puts a long sole flat on the ground, also when its photo was taken from above", () => {
    const mesh = wedge(0.09)
    const { place } = standAt({ meshes: [mesh] }, plain.spot, new Vector3(0, -1.2, 0), 1.25)
    const [heel, toe] = underside(mesh, place)
    expect(Math.abs(heel! - toe!)).toBeLessThan(0.09)
    const tried = wedge(0.09)
    expect(Math.abs(underside(tried, place)[0]! - underside(tried, place)[1]!)).toBeGreaterThan(0.12)
  })
})
