import { pathSegments, sameValue } from "@airdesign/doom"
import { expect, it } from "vitest"
import { shape, shapes } from "./shapes.js"

const strokes = (kind: string, values: object = {}) => {
  const drawing = shape({ kind, at: [0, 0], size: 100, ...values })
  if ("note" in drawing) throw new Error(drawing.note)
  return drawing.strokes
}

it("keeps every face motif distinct and lets each control change the ink", () => {
  const motifs = shapes("", "face", Infinity)
  const ink = motifs.map(({ kind, params }) => {
    const drawing = strokes(kind)
    for (const [name, param] of Object.entries(params)) {
      const choices =
        param.kind === "flag" ? [!param.default] : param.kind === "choice" ? param.values : [param.min, param.max]
      expect(
        choices.some((value) => !sameValue(strokes(kind, { [name]: value }), drawing)),
        kind + " " + name,
      ).toBe(true)
    }
    return drawing.map((s) => s.d).join("|")
  })
  expect(new Set(ink).size).toBeGreaterThanOrEqual(25)
  expect(new Set(ink).size).toBe(ink.length)
  expect(shapes("blush", "marks")[0]?.kind).toBe("blush")
  expect(shapes("blush", "face")[0]?.kind).toBe("cheek-blush")
})

it("directs the pupil without moving the lids and foreshortens the eye in profile", () => {
  for (const style of ["round", "sharp", "narrow", "sleepy"]) {
    const eye = (gaze: number, yaw = 0) => strokes("eye", { style, gaze, yaw })
    const lid = (gaze: number) => eye(gaze).find((s) => s.name === "Upper lid")!.d
    const xs = (gaze: number, yaw = 0) =>
      pathSegments(eye(gaze, yaw).find((s) => s.name === "Pupil")!.d, true).flatMap((s) =>
        s.kind === "close" ? [] : [s.to.x],
      )
    const span = (x: number[]) => Math.max(...x) - Math.min(...x)
    expect(lid(-1)).toEqual(lid(1))
    expect(Math.max(...xs(-1))).toBeLessThan(Math.min(...xs(1)))
    expect(span(xs(0, 90))).toBeLessThan(span(xs(0)))
  }
  expect(strokes("eye", { expression: "laugh" }).some((s) => s.name === "Pupil")).toBe(false)
  expect(strokes("mouth", { expression: "laugh" }).some((s) => s.name === "Teeth")).toBe(true)
})
