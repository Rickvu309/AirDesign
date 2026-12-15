import { describe, expect, it } from "vitest"
import { dragged, poseProps, stepped, turnStops, wrapped } from "./figure-turn"

const start = { azimuth: -40, elevation: 28, apart: 0.5 }

describe("turning a figure by hand", () => {
  it("turns round and round, and keeps the angle between -180 and 180", () => {
    expect(wrapped(190)).toBe(-170)
    expect(wrapped(-180)).toBe(180)
    expect(dragged(start, -720, 0).azimuth).toBe(wrapped(-40 + 360))
  })

  it("stops at a true plan from straight above and a true elevation from level, however far a drag goes", () => {
    expect(dragged(start, 0, 5000).elevation).toBe(90)
    expect(dragged(start, 0, -5000).elevation).toBe(0)
  })

  it("keeps an eye view's verticals vertical: a drag looks at most 30 degrees down or up", () => {
    const standing = { ...start, elevation: 0, standing: true }
    expect(dragged(standing, 0, 5000).elevation).toBe(30)
    expect(dragged(standing, 0, -5000).elevation).toBe(-30)
    const camera = { eye: [0, -150, 150], azimuth: -90 }
    expect(poseProps(dragged(standing, 10, 0), { camera }).camera).toEqual({ ...camera, azimuth: -45, elevation: 0 })
  })

  it("keeps the taken-apart pose while it turns", () => {
    expect(dragged(start, 37, -12).apart).toBe(0.5)
  })

  it("keeps the lens, framing and focus when it turns", () => {
    const camera = { azimuth: 10, elevation: 20, lens: 50, target: "Dial", zoom: 0.5, aperture: 2.8, focus: "Dial" }
    expect(poseProps(dragged(start, 10, 0), { camera }).camera).toEqual({ ...camera, azimuth: -45, elevation: 28 })
  })

  it("steps with arrow keys: left and right turn, up and down tilt, inside the stops", () => {
    expect(stepped(start, "ArrowLeft").azimuth).toBe(-40 + turnStops.step)
    expect(stepped(start, "ArrowRight").azimuth).toBe(-40 - turnStops.step)
    expect(stepped(start, "ArrowDown").elevation).toBe(28 + turnStops.tilt)
    expect(stepped({ ...start, elevation: turnStops.low }, "ArrowUp").elevation).toBe(turnStops.low)
  })

  it("keeps each posed part where the agent put it when a person turns the figure", () => {
    const parts = [{ on: "Rotor", offset: [0, 0, 40] }]
    expect(poseProps(dragged({ ...start, parts }, 30, 0)).pose).toEqual({ apart: 0.5, parts })
  })
})
