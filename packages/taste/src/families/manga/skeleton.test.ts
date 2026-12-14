import { describe, expect, it } from "vitest"
import { builds, skeletonOf } from "./skeleton.js"
import { project } from "./view.js"
import { type CharacterSpec, drawCharacter, figureOf } from "./character.js"
import { sheetBase } from "./testing/sheet.js"
import { doublesBack, reverses } from "./testing/hair-outline.js"

const near = (a: readonly number[], b: readonly number[]) => a.forEach((each, i) => expect(each).toBeCloseTo(b[i]!, 6))
const spec = (over: Partial<CharacterSpec>): CharacterSpec => ({ ...sheetBase, ...over })

describe("the skeleton", () => {
  it("stands each build its heads tall with the feet on the ground", () => {
    for (const [name, heads] of [
      ["child", 5],
      ["teen", 6.5],
      ["adult", 7.5],
    ] as const) {
      const { joints, build } = skeletonOf(builds[name], {})
      expect(build.heads).toBeCloseTo(heads, 0)
      expect(joints.leftAnkle.at[1]).toBeCloseTo(build.ankle, 6)
      expect(joints.head.at[1] + 1).toBeCloseTo(build.heads, 6)
    }
  })

  it("gives the adult manhwa proportions, seven and a half heads with long legs, and keeps the teen and child", () => {
    const legs = (name: keyof typeof builds) => skeletonOf(builds[name], {}).joints.pelvis.at[1] / builds[name].heads
    expect(builds.adult.heads).toBeGreaterThan(7.45)
    expect(builds.adult.heads).toBeLessThan(7.55)
    expect(legs("adult")).toBeGreaterThan(0.49)
    expect(legs("adult")).toBeGreaterThan(legs("teen") + 0.01)
    expect(builds.teen.heads).toBeCloseTo(6.202, 3)
    expect(builds.child.heads).toBeCloseTo(4.812, 3)
  })

  it("swings a thigh forward and bends the knee back, never past straight", () => {
    const build = builds.teen
    const kicked = skeletonOf(build, { leftHip: [90, 0, 0], leftKnee: [-90, 0, 0] }).joints
    const hip = kicked.leftHip.at
    near(kicked.leftKnee.at, [hip[0], hip[1], hip[2] + build.thigh])
    near(kicked.leftAnkle.at, [hip[0], hip[1] - build.shin, hip[2] + build.thigh])
    const wrong = skeletonOf(build, { leftKnee: [40, 0, 0] }).joints
    expect(wrong.leftAnkle.at[2]).toBeCloseTo(0, 6)
  })

  it("raises the right arm out to its own side", () => {
    const { joints } = skeletonOf(builds.teen, { rightShoulder: [0, 0, 90], leftShoulder: [0, 0, 90] })
    expect(joints.rightElbow.at[0]).toBeLessThan(joints.rightShoulder.at[0] - 1)
    expect(joints.leftElbow.at[0]).toBeGreaterThan(joints.leftShoulder.at[0] + 1)
    expect(joints.rightElbow.at[1]).toBeCloseTo(joints.rightShoulder.at[1], 6)
  })
})

describe("the view", () => {
  it("projects front, turned and tilted points", () => {
    near(project([1, 2, 0], { turn: 0, tilt: 0, lean: 0 }), [1, -2, 0])
    near(project([0, 0, 1], { turn: 90, tilt: 0, lean: 0 }), [1, 0, 0])
    near(project([0, 1, 0], { turn: 0, tilt: 90, lean: 0 }), [0, 0, 1])
    expect(project([0, 0, 1], { turn: 0, tilt: 0, lean: 0, lens: 10 })[0]).toBe(0)
    expect(project([1, 0, 2], { turn: 0, tilt: 0, lean: 0, lens: 10 })[0]).toBeCloseTo(1.25, 6)
  })
})

describe("the character", () => {
  const depthOf = (pieces: ReturnType<typeof figureOf>["pieces"], name: string) =>
    pieces.find(({ strokes }) => strokes[0]?.name === name)!.depth

  const painted = (turn: number, tilt: number) =>
    drawCharacter(spec({ view: { turn, tilt, lean: 0 } }), { w: 400, h: 900 }).map((s) => s.name)

  it("covers the top of each sleeve with the shoulder of the top when the arm hangs beside it", () => {
    for (const turn of [0, 180]) {
      const names = painted(turn, 0)
      for (const side of ["Left", "Right"]) {
        const sleeve = names.indexOf(side + " sleeve")
        expect(sleeve).toBeGreaterThan(-1)
        expect(names.indexOf("Chest")).toBeGreaterThan(sleeve)
      }
    }
  })

  it("draws the skirt hem over both shin caps", { timeout: 60_000 }, () => {
    for (const turn of [-90, 0, 35, 180])
      for (const tilt of [-35, 0, 35]) {
        const names = painted(turn, tilt)
        for (const side of ["Left", "Right"]) {
          const shin = names.indexOf(side + " shin")
          expect(shin).toBeGreaterThan(-1)
          expect(names.indexOf("Skirt")).toBeGreaterThan(shin)
        }
      }
  })

  it("paints the near arm over the chest and the far arm behind it in profile", () => {
    const { pieces } = figureOf(spec({ view: { turn: -90, tilt: 0, lean: 0 } }))
    expect(depthOf(pieces, "Left forearm")).toBeGreaterThan(depthOf(pieces, "Chest"))
    expect(depthOf(pieces, "Right forearm")).toBeLessThan(depthOf(pieces, "Chest"))
    const back = figureOf(spec({ view: { turn: 180, tilt: 0, lean: 0 } })).pieces
    const hairBack = back.find(({ strokes }) => strokes[0]?.name === "Hair back")!.depth
    expect(hairBack).toBeGreaterThan(depthOf(back, "Chest"))
  })

  it("inks every outline heavy first, then each shape in paper with a fine line", () => {
    const strokes = drawCharacter(sheetBase, { w: 200, h: 400 })
    const contours = strokes.filter(({ name }) => name === "Contour")
    const firstOther = strokes.findIndex(({ name }) => name !== "Contour")
    expect(contours.length).toBeGreaterThan(20)
    const later = strokes.slice(firstOther).flatMap(({ name }, i) => (name === "Contour" ? [i + firstOther] : []))
    for (const at of later) {
      const next = strokes.slice(at).find(({ name }) => name !== "Contour")!
      expect(next.name).toMatch(/forearm|palm|thumb|finger/)
    }
    const chest = strokes.find(({ name }) => name === "Chest")!
    expect(chest.fill).toBe("paper")
    expect(contours[0]!.width! / 2).toBeGreaterThan(chest.width! * 2)
  })

  it("draws the same person in the same box for the same props", () => {
    const box = { w: 220, h: 400 }
    expect(drawCharacter(sheetBase, box)).toEqual(drawCharacter(sheetBase, box))
  })

  it("keeps a full figure inside its box", () => {
    const box = { w: 220, h: 400 }
    for (const turn of [-90, 0, 35, 180]) {
      const numbers = drawCharacter(
        spec({ pose: { name: "run", joints: {} }, view: { turn, tilt: 0, lean: 0 } }),
        box,
      ).flatMap(({ d }) => d.match(/-?\d*\.?\d+/g)!.map(Number))
      const xs = numbers.filter((_, i) => i % 2 === 0)
      const ys = numbers.filter((_, i) => i % 2 === 1)
      expect(Math.min(...xs)).toBeGreaterThan(-2)
      expect(Math.max(...xs)).toBeLessThan(box.w + 2)
      expect(Math.min(...ys)).toBeGreaterThan(-2)
      expect(Math.max(...ys)).toBeLessThan(box.h + 2)
    }
  })
})

describe("the outlines", () => {
  const hulled = new Set(["Neck"])
  const hair = new Set(["Hair", "Hair back", "Hair tie"])
  const sampled = (d: string) => {
    const numbers = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number)
    const points: [number, number][] = []
    for (let i = 0; i + 1 < numbers.length; i += 2) points.push([numbers[i]!, numbers[i + 1]!])
    const [start, ...rest] = points
    const out: [number, number][] = []
    let from = start!
    for (let i = 0; i + 2 < rest.length; i += 3) {
      const [c1, c2, to] = [rest[i]!, rest[i + 1]!, rest[i + 2]!]
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const u = 1 - t
        const at = (k: 0 | 1) => u * u * u * from[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t * t * t * to[k]
        out.push([at(0), at(1)])
      }
      from = to
    }
    return out
  }
  const curls = (points: readonly [number, number][]) => {
    const turns = points.flatMap((p, i) => {
      const [a, b] = [points[(i + 1) % points.length]!, points[(i + 2) % points.length]!]
      const [ux, uy, vx, vy] = [a[0] - p[0], a[1] - p[1], b[0] - a[0], b[1] - a[1]]
      if (Math.hypot(ux, uy) < 0.5 || Math.hypot(vx, vy) < 0.5) return []
      return [Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)]
    })
    return reverses(turns)
  }

  it("keeps the neck smooth and hair edges from curling back on themselves", { timeout: 60_000 }, () => {
    for (const name of ["stand", "walk", "run", "point"] as const)
      for (const turn of [-90, 0, 35, 180]) {
        const strokes = drawCharacter(spec({ pose: { name, joints: {} }, view: { turn, tilt: 0, lean: 0 } }), {
          w: 400,
          h: 900,
        })
        const curled = strokes
          .filter(({ name: part, fill }) => fill !== undefined && (hulled.has(part) || hair.has(part)))
          .filter(({ d, name: part }) => (hair.has(part) ? doublesBack(d) : curls(sampled(d))))
          .map(({ name: part }) => `${name} ${String(turn)} ${part}`)
        expect(curled).toEqual([])
      }
  })
})
