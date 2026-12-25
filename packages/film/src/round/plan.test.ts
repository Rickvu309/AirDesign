import { describe, expect, it } from "vitest"
import { circle as turn } from "../pose/numbers.js"
import { circleIn } from "./circle.js"
import { knownOf } from "./known.js"
import { chosenFor, cutsAt, paceOf, type Round, spinOf } from "./plan.js"

type Paint = (right: number, down: number) => readonly [number, number, number]

function painted(width: number, height: number, x: number, y: number, r: number, inside: Paint) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let row = 0; row < height; row++)
    for (let column = 0; column < width; column++) {
      const [right, down] = [(column + 0.5 - x) / r, (row + 0.5 - y) / r]
      const wave = 12 * Math.sin(column * 0.11) * Math.cos(row * 0.07)
      const colour = Math.hypot(right, down) < 1 ? inside(right, down) : [150 + wave, 140 + wave, 120 + wave]
      data.set([...colour, 255], (row * width + column) * 4)
    }
  return { data, width, height }
}

const wedges =
  (count: number): Paint =>
  (right, down) =>
    Math.floor((Math.atan2(down, right) / turn + 1) * count * 2) % 2 === 0 ? [240, 240, 240] : [20, 20, 20]

describe("a run of round photos", () => {
  it.each([
    [600, 400, 330, 190, 110],
    [400, 600, 150, 380, 95],
  ])("finds the round thing in a %i by %i photo", (width, height, x, y, r) => {
    const found = circleIn(painted(width, height, x, y, r, () => [200, 70, 40]))!
    expect(found.sure).toBeGreaterThan(0.9)
    expect(Math.abs(found.x * width - x)).toBeLessThan(2)
    expect(Math.abs(found.y * width - y)).toBeLessThan(2)
    expect(Math.abs(found.r * width - r)).toBeLessThan(2)
    expect(found.edge).toBeNull()
  })

  it("fills its beats, never cuts faster than five times a second, and cuts faster as it goes", () => {
    for (const [bpm, fps] of [
      [70, 24],
      [120, 24],
      [124, 60],
      [180, 25],
    ] as const)
      for (const beats of [0.04, 1, 2, 3.5, 4, 8, 16, 128])
        for (let count = 1; count <= 8; count++) {
          const pace = paceOf(count, beats, { bpm, fps })
          const cuts = cutsAt(pace, { bpm, fps })
          const named = `${count} photos in ${beats} beats at ${bpm}, ${fps} pictures a second`
          const whole = pace.reduce((sum, part) => sum + part, 0)
          expect(whole, named).toBeCloseTo(beats)
          expect(cuts.at(-1), named).toBeGreaterThan(0)
          if (pace.length === 1) continue
          const gaps = cuts.slice(1).map((cut, at) => cut - cuts[at]!)
          expect(Math.min(...gaps) / fps, named).toBeGreaterThanOrEqual(0.2)
          const run = pace.slice(0, -1)
          const falling = run.every((part, at) => at === 0 || part <= run[at - 1]!)
          expect(falling, named).toBe(true)
          expect(pace.at(-1), named).toBeLessThanOrEqual(2 * pace[0]!)
        }
    expect(paceOf(8, 8, { bpm: 124, fps: 24 })).toHaveLength(8)
  })

  it.each([
    [3, 4],
    [3, 8],
    [7, 6],
    [7, 12],
    [8, 8],
  ])("cuts %i photos in %i beats on quarters of a beat", (count, beats) => {
    const pace = paceOf(count, beats, { bpm: 124, fps: 24 })
    expect(pace).toHaveLength(count)
    expect(pace.filter((part) => (part * 4) % 1 !== 0)).toEqual([])
  })

  it("turns a striped thing slowly enough not to flicker", () => {
    const striped = knownOf(painted(400, 400, 200, 200, 150, wedges(10)), { x: 0.5, y: 0.5, r: 0.375 })
    const calm = knownOf(
      painted(400, 400, 200, 200, 150, () => [200, 70, 40]),
      { x: 0.5, y: 0.5, r: 0.375 },
    )
    expect(Math.abs(striped.spokes - 10)).toBeLessThan(0.5)
    expect(calm.spokes).toBe(0)
    const seeded: Paint = (right, down) => {
      const dots = Math.sin(right * 31 + 5 * Math.sin(down * 17)) * Math.sin(down * 37 + 4 * Math.sin(right * 23))
      return dots > 0.3 ? [230, 200, 60] : [190, 50, 40]
    }
    const textured = knownOf(painted(400, 400, 200, 200, 150, seeded), { x: 0.5, y: 0.5, r: 0.375 })
    expect(textured.spokes).toBe(0)
    const tempo = { bpm: 120, fps: 24 }
    const turned = (spokes: number) => {
      const spin = spinOf([0, 48], [spokes], 1, tempo)
      return (spin(36) - spin(12)) / turn
    }
    expect(turned(striped.spokes) * 10).toBeLessThan(2.1)
    expect(turned(calm.spokes)).toBeGreaterThan(0.5)
  })

  it("puts a thing on paper it stands out from, and keeps what a person asked for", () => {
    const photo = painted(400, 400, 200, 200, 150, () => [250, 195, 30])
    const place = { x: 0.5, y: 0.5, r: 0.375 }
    const round: Round = { ...place, tall: 1, known: knownOf(photo, place) }
    const rounds = Array.from({ length: 6 }, () => round)
    const tempo = { bpm: 124, fps: 24 }
    const cuts = cutsAt(paceOf(6, 8, tempo), tempo)
    const asked = rounds.map((_, at) =>
      at === 2 ? { act: "world" as const, paper: "rgb(18, 52, 86)" } : { act: null, paper: null },
    )
    const chosen = chosenFor(rounds, asked, cuts, [2, 1], tempo, 5, "rgb(255, 194, 26)")
    expect(chosen[2]).toEqual({ act: "world", paper: "rgb(18, 52, 86)" })
    expect(chosen.filter(({ paper }) => paper === "rgb(255, 194, 26)" || paper === "rgb(245, 138, 31)")).toEqual([])
    expect(chosen.slice(1).every(({ paper }, at) => paper !== chosen[at]!.paper)).toBe(true)
    expect(new Set(chosen.map(({ act }) => act)).size).toBeGreaterThan(3)
  })
})
