import { pathIslands, pathSegments } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { shapedLoft } from "./body.js"
import { type CharacterSpec, type Look, figureOf } from "./character.js"
import { bodied, builds, skeletonOf } from "./skeleton.js"
import { sheetBase } from "./testing/sheet.js"
import { type Flat, flat } from "./view.js"

const ring = (d: string): Flat[] =>
  pathSegments(d).flatMap((segment) => (segment.kind === "close" ? [] : [[segment.to.x, segment.to.y] as Flat]))

function chord(d: string, from: Flat, to: Flat, t: number): readonly [number, number] {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const length = Math.hypot(dx, dy)
  const [ux, uy] = [dx / length, dy / length]
  const at: Flat = [from[0] + dx * t, from[1] + dy * t]
  const points = ring(d)
  const hits: number[] = []
  for (let i = 0; i < points.length; i++) {
    const [a, b] = [points[i]!, points[(i + 1) % points.length]!]
    const [sa, sb] = [(a[0] - at[0]) * ux + (a[1] - at[1]) * uy, (b[0] - at[0]) * ux + (b[1] - at[1]) * uy]
    if (sa > 0 === sb > 0) continue
    const k = sa / (sa - sb)
    hits.push((a[0] + (b[0] - a[0]) * k - at[0]) * -uy + (a[1] + (b[1] - a[1]) * k - at[1]) * ux)
  }
  return [Math.min(...hits), Math.max(...hits)]
}
const width = (d: string, from: Flat, to: Flat, t: number) => {
  const [low, high] = chord(d, from, to, t)
  return high - low
}

const holdsNear = (d: string, [px, py]: Flat) => {
  const points = ring(d)
  let hit = false
  for (let i = 0, k = points.length - 1; i < points.length; k = i++) {
    const [a, b] = [points[i]!, points[k]!]
    if (a[1] > py !== b[1] > py && px < ((b[0] - a[0]) * (py - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit || points.some(([x, y]) => Math.hypot(x - px, y - py) < 0.02)
}

const adult = (look: Partial<Look> = {}): Look => ({
  ...sheetBase.look,
  build: "adult",
  hair: "short",
  outfit: "casual",
  ...look,
})
const spec = (look: Partial<Look>, turn: number, over: Partial<CharacterSpec> = {}): CharacterSpec => ({
  ...sheetBase,
  look: adult(look),
  view: { turn, tilt: 0, lean: 0 },
  ...over,
})
const strokeOf = (figure: ReturnType<typeof figureOf>, name: string) =>
  figure.pieces.flatMap((piece) => piece.strokes).find((stroke) => stroke.name === name && stroke.fill !== undefined)!

describe("anatomy", () => {
  it("dips the outline at a section narrower than its neighbours", () => {
    const skeleton = skeletonOf(builds.adult, {})
    const view = { turn: 0, tilt: 0, lean: 0 }
    const loft = {
      name: "Test",
      from: "leftKnee",
      to: "leftAnkle",
      paint: "paper",
      bias: 0,
      sections: [
        [0, 0.3, 0.3],
        [0.5, 0.1, 0.1],
        [1, 0.3, 0.3],
      ],
    } as const
    const { stroke } = shapedLoft(loft, skeleton, view, 1)
    const [a, b] = [flat(skeleton.joints.leftKnee.at, view), flat(skeleton.joints.leftAnkle.at, view)]
    expect(pathIslands(stroke.d)).toHaveLength(1)
    expect(width(stroke.d, a, b, 0.5)).toBeLessThan(width(stroke.d, a, b, 0.05) * 0.6)
  })

  it("swells the forearm below the elbow and thins it at the wrist", () => {
    for (const turn of [-45, 0, 35]) {
      const figure = figureOf(spec({}, turn))
      const arm = strokeOf(figure, "Left forearm")
      const [elbow, wrist] = [figure.marks.leftElbow!, figure.marks.leftWrist!]
      expect(width(arm.d, elbow, wrist, 0.25) / width(arm.d, elbow, wrist, 0.92), `${turn}`).toBeGreaterThan(1.6)
    }
  })

  it("swells the calf behind the shin and narrows above the ankle", () => {
    for (const turn of [90, -90]) {
      const figure = figureOf(spec({ outfit: "dress" }, turn))
      const leg = strokeOf(figure, "Left shin")
      const [knee, ankle, toe] = [figure.marks.leftKnee!, figure.marks.leftAnkle!, figure.marks.leftToe!]
      expect(width(leg.d, knee, ankle, 0.3) / width(leg.d, knee, ankle, 0.8), `${turn}`).toBeGreaterThan(1.6)
      const [low, high] = chord(leg.d, knee, ankle, 0.3)
      const [dx, dy] = [ankle[0] - knee[0], ankle[1] - knee[1]]
      const front = Math.sign((toe[0] - ankle[0]) * -dy + (toe[1] - ankle[1]) * dx)
      expect(((low + high) / 2) * front, `${turn}`).toBeLessThan(0)
    }
  })

  it("slopes the shoulders down from the neck to the deltoid", () => {
    for (const outfit of ["casual", "coat", "suit"] as const) {
      const figure = figureOf(spec({ outfit }, 0))
      const top = ring(strokeOf(figure, "Chest").d)
      const [neck, shoulder] = [figure.marks.neck!, figure.marks.leftShoulder!]
      const topAt = (x: number) => {
        const ys = top.flatMap((p, i) => {
          const q = top[(i + 1) % top.length]!
          if (p[0] > x === q[0] > x) return []
          return [p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0])]
        })
        return Math.min(...ys)
      }
      const span = shoulder[0] - neck[0]
      const [inner, middle, outer] = [0.3, 0.6, 0.9].map((k) => topAt(neck[0] + span * k)) as [number, number, number]
      expect(Math.abs(outer - inner), outfit).toBeGreaterThan(Math.abs(span) * 0.25)
      expect(middle - inner, outfit).toBeGreaterThan((outer - inner) * 0.3)
    }
  })

  it("draws a male body broad in the shoulder and a female body full in the hip", () => {
    const measure = (body: "male" | "female") => {
      const figure = figureOf(spec({ body, outfit: "dress" }, 0))
      const [left, right] = [figure.marks.leftShoulder!, figure.marks.rightShoulder!]
      const [pelvis, chest] = [figure.marks.pelvis!, figure.marks.chest!]
      const hips = width(strokeOf(figure, "Skirt").d, chest, pelvis, 1.05)
      return { shoulders: Math.abs(left[0] - right[0]), hips }
    }
    const [male, female] = [measure("male"), measure("female")]
    expect(male.shoulders).toBeGreaterThan(female.shoulders * 1.12)
    expect(female.hips / female.shoulders).toBeGreaterThan((male.hips / male.shoulders) * 1.15)
  })

  it("keeps today's shape when no body is named", () => {
    for (const build of Object.values(builds)) expect(bodied(build, undefined)).toBe(build)
  })

  it("draws neck tendons where the neck faces the reader, and none from behind", () => {
    const tendons = (turn: number) =>
      figureOf(spec({}, turn, { shot: "bust" }))
        .pieces.flatMap((piece) => piece.strokes)
        .filter((stroke) => stroke.name === "Neck tendon")
    expect(tendons(0)).toHaveLength(2)
    expect(tendons(35).length).toBeGreaterThan(0)
    expect(tendons(180)).toHaveLength(0)
    for (const tendon of tendons(0)) expect(tendon.fill).toBe("ink")
  })

  it("marks a bare forearm's muscle inside the arm and hides it under a long sleeve", () => {
    const marks = (outfit: Look["outfit"]) => {
      const figure = figureOf(spec({ outfit }, 0))
      const piece = figure.pieces.find((each) => each.strokes[0]?.name === "Left forearm")!
      return { arm: piece.strokes[0]!.d, marks: piece.strokes.filter((stroke) => stroke.name === "Forearm line") }
    }
    const bare = marks("casual")
    expect(bare.marks).toHaveLength(1)
    for (const [x, y] of ring(bare.marks[0]!.d)) expect(holdsNear(bare.arm, [x, y]), `${x} ${y}`).toBe(true)
    expect(marks("coat").marks).toHaveLength(0)
  })

  it("fills a female chest forward in profile", () => {
    const front = (body?: "female") => {
      const figure = figureOf(spec({ outfit: "casual", ...(body === undefined ? {} : { body }) }, 90))
      const chest = figure.marks.chest!
      const xs = ring(strokeOf(figure, "Chest").d).map(([x]) => x - chest[0])
      return Math.max(...xs.map((x) => x * Math.sign(figure.marks.leftToe![0] - figure.marks.leftAnkle![0])))
    }
    expect(front("female")).toBeGreaterThan(front() * 1.04)
  })
})
