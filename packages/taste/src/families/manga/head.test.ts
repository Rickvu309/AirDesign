import { pathSegments } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { drawHead, expressionNames, eyeStyles, markNames } from "./head.js"
import type { Stroke } from "./ink.js"
import type { Flat } from "./view.js"

const face = (turn: number, tilt = 0, overrides: Partial<Parameters<typeof drawHead>[0]> = {}) =>
  drawHead({ eyes: "round", expression: "neutral", gaze: [0, 0], marks: [], ...overrides }, { turn, tilt, lean: 0 })
    .face

const points = (art: readonly Stroke[], name: string) =>
  art
    .filter((stroke) => stroke.name === name)
    .flatMap(({ d }) => pathSegments(d, true).flatMap((s) => (s.kind === "close" ? [] : [s.to])))

describe("manga faces", () => {
  it("gives each expression its own acting in front, three-quarter and profile views", () => {
    expect(eyeStyles).toEqual(expect.arrayContaining(["round", "sharp", "narrow", "sleepy"]))
    expect(expressionNames.length).toBeGreaterThanOrEqual(14)
    for (const eyes of eyeStyles) {
      for (const turn of [-90, -45, 0, 45, 90]) {
        const drawings = expressionNames.map((expression) => face(turn, 0, { eyes, expression }))
        expect(new Set(drawings.map((art) => JSON.stringify(art))).size).toBe(expressionNames.length)
      }
    }
  })

  it("hides the far eye at the bridge, then the near eye and nose behind the skull", () => {
    for (const side of [-1, 1]) {
      for (const tilt of [-35, 0, 35]) {
        const glints = (turn: number) => face(side * turn, tilt).filter((s) => s.name === "Catchlight")
        expect(glints(70)).toHaveLength(2)
        expect(glints(78)).toHaveLength(1)
        expect(glints(90)).toHaveLength(1)
        expect(glints(135)).toHaveLength(0)
        const profile = points(face(side * 90, tilt), "Head")
        const noseTip = profile[13]!
        expect(noseTip.x * side).toBeGreaterThan(tilt === 0 ? 0.42 : 0.3)
        expect(Math.hypot(noseTip.x, noseTip.y)).toBeGreaterThan(0.47)
        expect(face(side * 180, tilt)).toEqual(face(side * 180, tilt, { expression: "laugh" }))
      }
    }
  })

  it("keeps the pupil inside each eye at the corners of the gaze range", () => {
    for (const eyes of eyeStyles) {
      for (const gaze of [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ] as const) {
        const drawing = face(0, 0, { eyes, gaze })
        const pupils = drawing.filter((s) => s.name === "Pupil")
        expect(pupils).toHaveLength(2)
        for (const pupil of pupils) {
          const vertices = points([pupil], "Pupil")
          expect(vertices.length).toBeGreaterThan(2)
          for (const { x, y } of vertices) {
            expect(Math.abs(Math.abs(x) - 0.16)).toBeLessThanOrEqual(0.1)
            expect(Math.abs(y - 0.05)).toBeLessThanOrEqual(0.08)
          }
        }
      }
    }
  })

  it("keeps cheek marks below visible eyes and the vein above the hair", () => {
    expect(markNames).toEqual(expect.arrayContaining(["blush", "sweat", "tears", "vein", "gloom"]))
    const marks = ["blush", "tears", "gloom"] as const
    for (const turn of [0, 45, 90, 180]) {
      const cheeks = face(turn, 0, { marks })
      for (const name of marks) {
        expect(cheeks.filter((s) => s.name === name)).toHaveLength(turn < 90 ? 2 : turn === 90 ? 1 : 0)
      }
    }
    const { front } = drawHead(
      { eyes: "round", gaze: [0, 0], expression: "angry", marks: ["anger", "vein"] },
      { turn: -35, tilt: 15, lean: 5 },
    )
    expect(front.filter((s) => s.name === "vein")).toHaveLength(1)
  })

  it("moves both pupils in the gaze direction and keeps closed eyes shut", () => {
    for (const turn of [-45, 0, 45]) {
      const centres = (gaze: Flat) =>
        face(turn, 0, { gaze })
          .filter((s) => s.name === "Pupil")
          .map((s) => {
            const p = points([s], "Pupil")
            return p.reduce((total, { x }) => total + x, 0) / p.length
          })
      const left = centres([-1, 0])
      const right = centres([1, 0])
      expect(left).toHaveLength(2)
      for (const [i, x] of left.entries()) expect(right[i]).toBeGreaterThan(x)
      for (const expression of ["laugh", "cry"] as const) {
        expect(face(turn, 0, { expression, gaze: [-1, 1] })).toEqual(face(turn, 0, { expression, gaze: [1, -1] }))
      }
    }
  })

  it("keeps the silhouette from folding back through the turn", () => {
    for (const tilt of [-35, 0, 35])
      for (let turn = 0; turn <= 180; turn += 3) {
        const segments = pathSegments(face(turn, tilt).find((s) => s.name === "Head")!.d, true)
        const contour = segments.flatMap((edge, i) => {
          const start = segments[i - 1]
          if (!start || start.kind === "close" || edge.kind === "close" || edge.kind === "move") return []
          const lipCorner = i === 9 && turn > 70 && turn < 121
          if (edge.kind !== "cubic") return [{ ...edge.to, lipCorner }]
          return [0.25, 0.5, 0.75, 1].map((t) => {
            const u = 1 - t
            const at = (k: "x" | "y") =>
              u ** 3 * start.to[k] + 3 * u * u * t * edge.c1[k] + 3 * u * t * t * edge.c2[k] + t ** 3 * edge.to[k]
            return { x: at("x"), y: at("y"), lipCorner: false }
          })
        })
        const turns = contour.map((a, i) => {
          const p = contour.at(i - 1)!,
            b = contour[(i + 1) % contour.length]!
          const ux = a.x - p.x,
            uy = a.y - p.y,
            vx = b.x - a.x,
            vy = b.y - a.y
          return (Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * 180) / Math.PI
        })
        const direction = Math.sign(turns.reduce((sum, n) => sum + n, 0))
        const fold = turns.findIndex((angle, i) => -direction * angle > (contour[i]!.lipCorner ? 65 : 10))
        expect(fold, JSON.stringify({ turn, tilt, at: contour[fold], angle: turns[fold] })).toBe(-1)
      }
  })

  it("moves the eye line with the camera and shows the underside of a raised chin", () => {
    for (const turn of [0, 35, -35]) {
      const up = face(turn, -35)
      const down = face(turn, 35)
      const level = face(turn, 0)
      const line = (strokes: readonly Stroke[], name: string) => {
        const heights = points(strokes, name).map((p) => p.y)
        return (Math.min(...heights) + Math.max(...heights)) / 2
      }
      const skull = points(level, "Head").map((p) => p.y)
      const height = Math.max(...skull) - Math.min(...skull)
      expect(line(down, "Pupil") - line(up, "Pupil")).toBeGreaterThan(height * 0.33)
      expect(line(down, "Pupil")).toBeGreaterThan(line(down, "Ear"))
      expect(line(up, "Pupil")).toBeLessThan(line(up, "Ear"))
      expect(up.some((s) => s.name === "Under chin" && s.fill === "tone")).toBe(true)
      expect(down.some((s) => s.name === "Under chin")).toBe(false)
      expect(up.some((s) => s.name === "Nostrils")).toBe(true)
    }
  })
})
