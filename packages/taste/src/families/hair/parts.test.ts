import { pathLimit, pathSegments } from "@airdesign/doom"
import { createCanvas, Path2D } from "@napi-rs/canvas"
import { describe, expect, it } from "vitest"
import { type Param, placed } from "../shapes/index.js"
import { shapes } from "./index.js"

const examples = (param: Param) =>
  param.kind === "number" ? [param.min, param.max] : param.kind === "choice" ? param.values : [true, false]
const bad = (param: Param) => (param.kind === "number" ? param.max + 1 : param.kind === "choice" ? "missing" : 1)

const context = createCanvas(1, 1).getContext("2d")

describe("hair shapes", () => {
  it.each(Object.keys(shapes))("draws %s consistently at every parameter limit", (kind) => {
    const at = { kind, at: [110, 100], size: 120, turn: -22, flip: true }
    const initial = placed(shapes, at)
    expect(initial).toHaveProperty("strokes")
    for (const [key, param] of Object.entries(shapes[kind]!.params)) {
      expect(placed(shapes, { ...at, [key]: bad(param) })).toMatchObject({ field: key })
      for (const value of examples(param)) {
        const request = { ...at, [key]: value }
        const drawn = placed(shapes, request)
        if ("note" in drawn) throw Error(drawn.note)
        expect(drawn).toEqual(placed(shapes, request))
        if (value !== param.default) expect(drawn).not.toEqual(initial)
        for (const stroke of drawn.strokes) {
          expect(stroke.d.length).toBeLessThan(pathLimit)
          const segments = pathSegments(stroke.d, true)
          expect(segments.length).toBeGreaterThan(1)
          if (stroke.name.endsWith("flyaways")) {
            const mass = new Path2D(drawn.strokes[0]!.d)
            for (const segment of segments)
              if (segment.kind === "move") expect(context.isPointInPath(mass, segment.to.x, segment.to.y)).toBe(true)
          }
        }
      }
    }
  })
})
