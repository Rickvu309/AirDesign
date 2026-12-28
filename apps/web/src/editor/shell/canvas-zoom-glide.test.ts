import { describe, expect, it } from "vitest"
import { panGlide, startGlide, stepGlide } from "./canvas-zoom-glide"

describe("canvas zoom glide math", () => {
  const stage = { left: 100, top: 50, width: 1000, height: 700 }
  const box = { left: 200, top: 100 }

  it("pins the slide point under the cursor across single and multi-step zooms", () => {
    const base = startGlide(0.5, stage, box)
    const first = stepGlide(base, 1.0, { clientX: 400, clientY: 250 })
    expect(first.anchor.point.x).toBeCloseTo(400, 9)
    expect(first.anchor.point.y).toBeCloseTo(300, 9)
    expect(first.baseBoxLeft + first.tx + first.anchor.point.x * first.scale).toBeCloseTo(400, 9)
    expect(first.baseBoxTop + first.ty + first.anchor.point.y * first.scale).toBeCloseTo(250, 9)

    const second = stepGlide(first, 1.5, { clientX: 500, clientY: 300 })
    expect(second.anchor.point.x).toBeCloseTo(500, 9)
    expect(second.anchor.point.y).toBeCloseTo(350, 9)
    expect(second.baseBoxLeft + second.tx + second.anchor.point.x * second.scale).toBeCloseTo(500, 9)
    expect(second.baseBoxTop + second.ty + second.anchor.point.y * second.scale).toBeCloseTo(300, 9)
    expect(second.anchor.at).toEqual({ x: 400, y: 250 })
  })

  it("shifts transform and settle anchor together when panning mid-glide", () => {
    const base = startGlide(0.5, stage, box)
    const zoomed = stepGlide(base, 1.25, { clientX: 350, clientY: 220 })
    const panned = panGlide(zoomed, { x: -40, y: 25 })
    expect(panned.tx).toBeCloseTo(zoomed.tx - 40, 9)
    expect(panned.ty).toBeCloseTo(zoomed.ty + 25, 9)
    expect(panned.anchor.point).toEqual(zoomed.anchor.point)
    expect(panned.anchor.at).toEqual({ x: zoomed.anchor.at.x - 40, y: zoomed.anchor.at.y + 25 })
    expect(panned.baseBoxLeft + panned.tx + panned.anchor.point.x * panned.scale).toBeCloseTo(310, 9)
    expect(panned.baseBoxTop + panned.ty + panned.anchor.point.y * panned.scale).toBeCloseTo(245, 9)
  })
})
