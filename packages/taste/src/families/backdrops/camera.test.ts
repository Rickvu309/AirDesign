import { describe, expect, it } from "vitest"
import {
  type Point,
  type View,
  cameraOf,
  clipFrame,
  clipLine,
  clipNear,
  clipSegment,
  horizonOf,
  screenOf,
  viewOf,
} from "./camera.js"

const project = (point: Point, view: View) => {
  const seen = cameraOf(point, view)
  return seen[2] < 0.05 ? undefined : screenOf(seen, view)
}

const level = { at: [0, 0] as const, height: 1.6, turn: 0, tilt: 0, lens: 43.27 }

describe("backdrop camera", () => {
  it("projects a point ahead onto the centre and scales by distance", () => {
    const view = viewOf(level, 300, 400)
    expect(view.focal).toBeCloseTo(500)
    expect(project([0, 10, 1.6], view)).toEqual([150, 200])
    const [x, y] = project([1, 10, 0.6], view)!
    expect(x).toBeCloseTo(200)
    expect(y).toBeCloseTo(250)
  })

  it("keeps verticals upright when the camera is level", () => {
    const view = viewOf({ ...level, turn: 25 }, 600, 400)
    const [low, high] = [project([3, 12, 0], view)!, project([3, 12, 9], view)!]
    expect(low[0]).toBeCloseTo(high[0])
  })

  it("sinks the horizon as the camera tilts up and turns without moving it", () => {
    const flat = viewOf(level, 600, 400)
    expect(horizonOf(flat)).toBeCloseTo(200)
    const up = viewOf({ ...level, tilt: 20, turn: 40 }, 600, 400)
    expect(horizonOf(up)).toBeCloseTo(200 + up.focal * Math.tan((20 * Math.PI) / 180))
    const far = project([Math.sin((40 * Math.PI) / 180) * 1e6, Math.cos((40 * Math.PI) / 180) * 1e6, 1.6], up)!
    expect(far[1]).toBeCloseTo(horizonOf(up), 3)
  })

  it("drops points behind the camera and cuts shapes at the near plane", () => {
    const view = viewOf(level, 600, 400)
    expect(project([0, -1, 1.6], view)).toBeUndefined()
    const cut = clipNear([
      [0, 0, -1],
      [1, 0, 1],
      [0, 1, 1],
    ])
    expect(cut.every(([, , z]) => z >= 0.05)).toBe(true)
    expect(cut).toHaveLength(4)
    expect(clipSegment([0, 0, -2], [0, 0, -1])).toBeUndefined()
    expect(clipSegment([0, 0, -1], [0, 0, 1])?.[0][2]).toBeCloseTo(0.05)
  })

  it("keeps ink inside the frame", () => {
    expect(clipLine([-10, 5], [10, 5], 4, 10)).toEqual([
      [0, 5],
      [4, 5],
    ])
    expect(clipLine([-10, -5], [-1, -5], 4, 10)).toBeUndefined()
    const square = clipFrame(
      [
        [-5, -5],
        [15, -5],
        [15, 15],
        [-5, 15],
      ],
      10,
      10,
    )
    expect(square.every(([x, y]) => x >= 0 && x <= 10 && y >= 0 && y <= 10)).toBe(true)
  })
})
