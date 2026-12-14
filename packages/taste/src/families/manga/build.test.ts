import { pathSegments } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { type CharacterSpec, buildNames, figureOf } from "./character.js"
import type { PoseName } from "./poses.js"
import { sheetBase } from "./testing/sheet.js"

type Build = CharacterSpec["look"]["build"]
const figure = (build: Build, turn: number, name: PoseName = "stand") =>
  figureOf({
    ...sheetBase,
    look: { ...sheetBase.look, build },
    pose: { name, joints: {} },
    view: { turn, tilt: 0, lean: 0 },
  })
const waistOf = (build: Build) => {
  const { pieces, marks } = figure(build, 0)
  const piece = pieces.find(({ strokes }) => strokes.some((stroke) => stroke.name === "Chest"))!
  const [top, low] = [marks.chest![1], marks.pelvis![1]]
  const xs = pathSegments(piece.strokes.find((stroke) => stroke.name === "Chest")!.d).flatMap((s) =>
    s.kind === "close" || s.to.y < top || s.to.y > low ? [] : [s.to.x],
  )
  return Math.max(...xs) - Math.min(...xs)
}

describe("the elderly build", () => {
  it("is a build beside the others", () => {
    expect(buildNames).toEqual(["child", "teen", "adult", "elderly"])
  })

  it("stands shorter than the teen", () => {
    const height = (build: Build) => {
      const { marks } = figure(build, 0)
      return marks.leftAnkle![1] - marks.head![1]
    }
    expect(height("elderly")).toBeLessThan(height("teen") * 0.95)
    expect(height("elderly")).toBeGreaterThan(height("child"))
  })

  it("stoops forward at the spine and neck in profile", () => {
    const lead = (build: Build) => {
      const { marks } = figure(build, 90)
      return Math.abs(marks.head![0] - marks.pelvis![0])
    }
    expect(lead("elderly")).toBeGreaterThan(lead("teen") + 0.25)
  })

  it("has narrower shoulders and a softer waist than the teen", () => {
    const span = (build: Build) => {
      const { marks } = figure(build, 0)
      return marks.leftShoulder![0] - marks.rightShoulder![0]
    }
    expect(span("elderly")).toBeLessThan(span("teen") * 0.95)
    const softness = (build: Build) => waistOf(build) / span(build)
    expect(softness("elderly")).toBeGreaterThan(softness("teen") * 1.05)
  })
})
