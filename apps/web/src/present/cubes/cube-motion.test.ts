import { describe, expect, it } from "vitest"
import { type Scene, advance, building, burst, dropping, flying, pace, resting, struck } from "./cube-motion"
import { type CubeSketch, type Pose, carried, onSlide, upright } from "./cube-space"

const view = {
  centre: [2, 2, 0.5] as const,
  turn: -20,
  tilt: 17,
  away: 20,
  scale: 40,
  dx: 300,
  dy: 200,
}

const hex = (code: string) => `#${code}`

function scene(count: number, more: Partial<CubeSketch["view"]> = {}, x = 0): Scene {
  const sketch: CubeSketch = {
    cubes: Array.from({ length: count }, (_, at) => ({ at: [at % 4, Math.floor(at / 4), 0] as const, tone: "lit" })),
    view: { ...view, ...more },
    shear: 0.5,
    seam: { color: hex("ffffff"), opacity: 0.4, weight: 1 },
    shadow: { color: hex("000000"), opacity: 0.1, weight: 0 },
    tones: { lit: [hex("ff0000"), hex("ff8080"), hex("800000")] },
  }
  return { sketch, placed: { view: sketch.view, x, y: 0 } }
}

function finish(swarm: ReturnType<typeof building>) {
  let frames = 0
  while (advance(swarm, 1 / 60)) if ((frames += 1) > 600) throw new Error("the cubes never came to rest")
  return frames / 60
}

const home = ({ motes }: ReturnType<typeof building>) =>
  motes.every(({ pose, home }) => pose === home && pose.size === 1 && pose.turn === upright)

describe("cubes in motion", () => {
  it("builds every cube onto its place in about a second and a half, then stops asking for frames", () => {
    const swarm = building(scene(16))
    expect(swarm.motes.every(({ pose }) => pose.size === 0)).toBe(true)
    expect(finish(swarm)).toBeLessThan(pace.build.spread + pace.build.lasts + 0.1)
    expect(home(swarm)).toBe(true)
    expect(advance(swarm, 1 / 60)).toBe(false)
  })

  it.each([
    [16, 5],
    [5, 16],
    [7, 7],
    [1, 12],
  ])("flies %i cubes into %i and ends with exactly the next slide's", (from, to) => {
    const next = scene(to, { turn: 30, scale: 25, dx: 500 }, 100)
    const swarm = flying(resting(scene(from)), next)
    expect(swarm.motes).toHaveLength(Math.max(from, to))
    finish(swarm)
    expect(swarm.motes).toHaveLength(to)
    expect(home(swarm)).toBe(true)
    const places = swarm.motes.map(({ pose }) => pose.at.join())
    expect(new Set(places).size).toBe(to)
  })

  it("builds a wide row in the same time as a tall stack", () => {
    const wide = scene(24)
    const cubes = wide.sketch.cubes.map(({ at: [x], tone }) => ({ at: [0, x, 0] as const, tone }))
    const across = wide.sketch.cubes.map((each, at) => ({ ...each, at: [at, 0, 0] as const }))
    const lasts = [cubes, across].map((each) => building({ ...wide, sketch: { ...wide.sketch, cubes: each } }).lasts)
    expect(Math.max(...lasts)).toBeLessThanOrEqual(pace.build.spread + pace.build.lasts)
  })

  it("starts a flight where each cube was last seen, even mid-build", () => {
    const old = building(scene(8))
    for (let frame = 0; frame < 64; frame += 1) advance(old, 1 / 60)
    const next = scene(8, { turn: 45, tilt: 40, scale: 18, dx: 640, dy: 420 }, 60)
    const seen = old.motes
      .filter(({ pose }) => pose.size > 0)
      .map(({ pose }) => onSlide(old.scene.placed, pose.at))
      .toSorted((one, two) => one.x - two.x || one.y - two.y)
    const starts = flying(old, next)
      .motes.map(({ pose }) => onSlide(next.placed, pose.at))
      .toSorted((one, two) => one.x - two.x || one.y - two.y)
    expect(seen).toHaveLength(starts.length)
    for (const [at, { x, y }] of starts.entries()) {
      expect(x).toBeCloseTo(seen[at]!.x, 3)
      expect(y).toBeCloseTo(seen[at]!.y, 3)
    }
  })

  it("keeps a cube's size on the slide when it changes views", () => {
    const [one, two] = [scene(4), scene(4, { scale: 90, turn: 10 }, 40)]
    const pose: Pose = { at: [1.5, 0.5, 0.5], turn: upright, size: 1 }
    const moved = carried(pose, one.placed, two.placed)
    const [before, after] = [onSlide(one.placed, pose.at), onSlide(two.placed, moved.at)]
    expect(after.grow * moved.size).toBeCloseTo(before.grow, 6)
  })

  it("falls apart above the floor when struck and builds itself again", () => {
    const swarm = resting(scene(16))
    burst(swarm, [2, 1, 0.5])
    for (let frame = 0; frame < 30; frame += 1) {
      advance(swarm, 1 / 60)
      expect(swarm.motes.every(({ pose }) => pose.at[1] >= 0.5)).toBe(true)
    }
    expect(home(swarm)).toBe(false)
    burst(swarm, [0, 0, 0])
    finish(swarm)
    expect(home(swarm)).toBe(true)
  })

  it("lets every cube go when the next slide has none", () => {
    const swarm = dropping(resting(scene(9)))
    finish(swarm)
    expect(swarm.motes).toEqual([])
  })

  it("strikes a cube only where one is drawn", () => {
    const swarm = resting(scene(16))
    const { placed } = swarm.scene
    const spot = onSlide(placed, swarm.motes[5]!.pose.at)
    expect(struck(swarm, placed, spot.x, spot.y)).not.toBeNull()
    expect(struck(swarm, placed, spot.x + 900, spot.y)).toBeNull()
  })
})
