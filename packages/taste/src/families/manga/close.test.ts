import { pathSegments } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { type CharacterSpec, drawCharacter, figureOf, shots } from "./character.js"
import type { Piece, Stroke } from "./ink.js"
import { outfitNames } from "./outfits.js"
import { poseNames } from "./poses.js"
import { sheetBase } from "./testing/sheet.js"

type Box = readonly [number, number, number, number]
const boxOf = (strokes: readonly Stroke[]): Box => {
  const points = strokes.flatMap(({ d }) =>
    pathSegments(d).flatMap((s) => (s.kind === "close" ? [] : s.kind === "cubic" ? [s.c1, s.c2, s.to] : [s.to])),
  )
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
const widthOf = ([x0, , x1]: Box) => x1 - x0
const spec = (over: Partial<CharacterSpec>): CharacterSpec => ({ ...sheetBase, ...over })
const named = (pieces: readonly Piece[], name: string) =>
  pieces.flatMap(({ strokes }) => strokes).filter((stroke) => stroke.name === name)
const strokesNamed = (strokes: readonly Stroke[], name: string) => strokes.filter((stroke) => stroke.name === name)

describe("an arm aimed at the reader", () => {
  const aimedAt = (forward: number) =>
    figureOf(spec({ pose: { name: "point", joints: { rightShoulder: [forward, 0, 0], rightElbow: [0, 0, 0] } } }))
      .pieces
  const near = (name: string) => widthOf(boxOf(named(aimedAt(90), name)))
  const far = (name: string) => widthOf(boxOf(named(aimedAt(-90), name)))

  it("draws the hand nearer the camera larger than the same hand aimed away", () => {
    expect(near("Right palm")).toBeGreaterThan(far("Right palm") * 1.3)
  })

  it("draws the arm nearer the camera wider than the same arm aimed away", () => {
    expect(near("Right forearm")).toBeGreaterThan(far("Right forearm") * 1.2)
  })

  it("shortens the arm on the page as it turns toward the camera", () => {
    const reach = (forward: number) => {
      const { marks } = figureOf(
        spec({ pose: { name: "point", joints: { rightShoulder: [forward, 0, 0], rightElbow: [0, 0, 0] } } }),
      )
      return Math.hypot(marks.rightWrist![0] - marks.rightShoulder![0], marks.rightWrist![1] - marks.rightShoulder![1])
    }
    expect(reach(90)).toBeLessThan(reach(0) * 0.5)
    expect(reach(45)).toBeLessThan(reach(0))
    expect(reach(45)).toBeGreaterThan(reach(90))
  })
})

describe("the elderly default outfit", () => {
  it("is home clothes with trousers, selectable for any build", () => {
    expect(outfitNames).toContain("home")
    const { pieces } = figureOf(spec({ look: { ...sheetBase.look, build: "teen", outfit: "home" } }))
    expect(named(pieces, "Skirt")).toHaveLength(0)
    expect(named(pieces, "Left shin").length + named(pieces, "Right shin").length).toBeGreaterThan(0)
  })

  it("has a different top from the casual outfit", () => {
    const draw = (outfit: CharacterSpec["look"]["outfit"]) =>
      figureOf(spec({ look: { ...sheetBase.look, build: "elderly", outfit } }))
        .pieces.flatMap(({ strokes }) => strokes)
        .map(({ name }) => name)
    expect(draw("home")).not.toEqual(draw("casual"))
  })
})

describe("an extreme crop of the eyes or the mouth", () => {
  const box = { w: 400, h: 400 }
  const face = {
    shot: "face" as const,
    expression: "smile" as const,
    view: { turn: 20, tilt: 0, lean: 0 },
  }
  const span = (shot: "face" | "eyes" | "mouth", name: string) =>
    widthOf(boxOf(strokesNamed(drawCharacter(spec({ ...face, shot }), box), name)))

  it("is a shot", () => {
    expect(shots).toContain("eyes")
    expect(shots).toContain("mouth")
  })

  it("frames the eyes larger than a face shot", () => {
    expect(span("eyes", "Iris")).toBeGreaterThan(span("face", "Iris") * 1.6)
  })

  it("frames the mouth larger than a face shot", () => {
    expect(span("mouth", "Lower lip")).toBeGreaterThan(span("face", "Lower lip") * 1.6)
  })
})

describe("a close-up of the hands", () => {
  const raised = { rightShoulder: [40, 0, 10], rightElbow: [110, 0, 0] } as const
  const box = { w: 400, h: 400 }

  it("is a shot that frames the hands larger than a bust shot", () => {
    expect(shots).toContain("hands")
    const palm = (shot: CharacterSpec["shot"]) =>
      widthOf(
        boxOf(
          strokesNamed(
            drawCharacter(
              spec({ shot, pose: { name: "stand", joints: raised }, holding: { right: "umbrella-open" } }),
              box,
            ),
            "Right palm",
          ),
        ),
      )
    expect(palm("hands")).toBeGreaterThan(palm("bust") * 1.8)
    expect(palm("hands")).toBeGreaterThan(box.w * 0.12)
  })

  it("keeps the held umbrella's handle and the hand inside the frame", () => {
    const strokes = drawCharacter(
      spec({ shot: "hands", pose: { name: "stand", joints: raised }, holding: { right: "umbrella-open" } }),
      box,
    )
    for (const name of ["Right palm", "Umbrella open"]) {
      const [x0, y0, x1, y1] = boxOf(strokesNamed(strokes, name).slice(0, name === "Right palm" ? 1 : 30))
      expect(x1, name).toBeGreaterThan(0)
      expect(x0, name).toBeLessThan(box.w)
      expect(y1, name).toBeGreaterThan(0)
      expect(y0, name).toBeLessThan(box.h)
    }
  })

  it("keeps close-up ink no heavier than a bust shot's", () => {
    const heaviest = (shot: CharacterSpec["shot"]) =>
      Math.max(...drawCharacter(spec({ shot }), box).map(({ width }) => width ?? 0))
    expect(heaviest("hands")).toBeLessThanOrEqual(heaviest("bust") * 1.01)
  })
})

describe("two hands on one umbrella", () => {
  const both = spec({
    pose: { name: "holdBoth" as CharacterSpec["pose"]["name"], joints: {} },
    holding: { right: "umbrella-open", left: "umbrella-open" },
  })

  it("has a pose for it", () => {
    expect(poseNames).toContain("holdBoth")
  })

  it("draws the umbrella once with both grips on its shaft", () => {
    const { pieces, marks } = figureOf(both)
    const props = pieces.filter(({ strokes }) => strokes[0]?.name === "Umbrella open")
    expect(props).toHaveLength(1)
    const [right, left] = [marks.rightGrip!, marks.leftGrip!]
    const hand = sheetBase.look.build === "teen" ? 0.62 : 1
    expect(Math.abs(right[0] - left[0])).toBeLessThan(hand * 0.25)
    expect(Math.abs(right[1] - left[1])).toBeGreaterThan(hand * 0.25)
    expect(Math.abs(right[1] - left[1])).toBeLessThan(hand * 0.9)
  })

  it("still draws two umbrellas when the hands hold them apart", () => {
    const { pieces } = figureOf(spec({ holding: { right: "umbrella-open", left: "umbrella-open" } }))
    expect(pieces.filter(({ strokes }) => strokes[0]?.name === "Umbrella open")).toHaveLength(2)
  })
})
