import { pathSegments } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { type CharacterSpec, drawCharacter, figureOf } from "./character.js"
import type { Flat } from "./view.js"
import { sheetBase } from "./testing/sheet.js"

const adult = {
  ...sheetBase.look,
  build: "adult" as const,
  hair: "short" as const,
  eyes: "sharp" as const,
  face: "sharp" as const,
}
const worn = (
  pose: CharacterSpec["pose"]["name"],
  outfit: CharacterSpec["look"]["outfit"],
  view: CharacterSpec["view"],
  over: Partial<CharacterSpec> = {},
): CharacterSpec => ({
  ...sheetBase,
  look: { ...adult, outfit },
  pose: { name: pose, joints: {} },
  view,
  ...over,
})
const ring = (d: string): Flat[] =>
  pathSegments(d).flatMap((segment) => (segment.kind === "close" ? [] : [[segment.to.x, segment.to.y] as Flat]))
const named = (spec: CharacterSpec, part: string) =>
  figureOf(spec)
    .pieces.flatMap((piece) => piece.strokes)
    .filter((stroke) => stroke.name === part)
const span = (points: readonly Flat[], axis: 0 | 1) =>
  Math.max(...points.map((point) => point[axis])) - Math.min(...points.map((point) => point[axis]))

describe("clothes that fold", () => {
  it("hangs each coat tail as a straight panel from the front", () => {
    for (const turn of [-90, -45, 0, 45, 90]) {
      for (const side of ["Left", "Right"]) {
        const tail = named(worn("stand", "coat", { turn, tilt: 0, lean: 0 }), `${side} coat tail`)
        expect(tail, `${String(turn)} ${side}`).toHaveLength(1)
        const points = ring(tail[0]!.d)
        expect(points.length, `${String(turn)} ${side} corners`).toBeLessThanOrEqual(6)
        const [width, height] = [span(points, 0), span(points, 1)]
        const hem = points.filter(([, y]) => y > Math.max(...points.map(([, py]) => py)) - height * 0.2)
        expect(height, `${String(turn)} ${side} tall`).toBeGreaterThan(width * 2)
        expect(span(hem, 1), `${String(turn)} ${side} flat hem`).toBeLessThan(0.08)
      }
    }
  })

  it("draws a shoe sole as an oval when seen from below", () => {
    const strokes = figureOf(worn("stand", "coat", { turn: 0, tilt: -55, lean: 0 })).pieces.flatMap(
      (piece) => piece.strokes,
    )
    for (const side of ["Left", "Right"]) {
      const sole = strokes.find((stroke) => stroke.name === `${side} sole`)
      expect(sole, side).toBeDefined()
      const points = ring(sole!.d)
      const [width, height] = [span(points, 0), span(points, 1)]
      const aspect = Math.max(width, height) / Math.min(width, height)
      expect(aspect, side).toBeGreaterThan(1.8)
      expect(aspect, side).toBeLessThan(4.2)
      const [cx, cy] = [
        points.reduce((sum, [x]) => sum + x, 0) / points.length,
        points.reduce((sum, [, y]) => sum + y, 0) / points.length,
      ]
      const [rx, ry] = [width / 2 || 1, height / 2 || 1]
      const worst = Math.max(...points.map(([x, y]) => Math.abs(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 - 1)))
      expect(worst, `${side} oval`).toBeLessThan(0.35)
    }
  })

  it("packs elbow folds into a bent arm and leaves a straight arm almost smooth", () => {
    const folds = (pose: CharacterSpec["pose"]["name"]) =>
      named(worn(pose, "coat", { turn: 25, tilt: 0, lean: 0 }), "Elbow fold").length
    expect(folds("stand")).toBeLessThanOrEqual(2)
    expect(folds("punch")).toBeGreaterThan(folds("stand") + 1)
  })

  it("draws a shoulder fold only while an arm is raised", () => {
    const folds = (pose: CharacterSpec["pose"]["name"]) =>
      named(worn(pose, "coat", { turn: 0, tilt: 0, lean: 0 }), "Shoulder fold").length
    expect(folds("stand")).toBe(0)
    expect(folds("cut")).toBeGreaterThan(0)
  })

  it("keeps one knee crease while standing and bunches the knee when it bends", () => {
    const folds = (pose: CharacterSpec["pose"]["name"]) =>
      named(worn(pose, "casual", { turn: 20, tilt: 0, lean: 0 }), "Knee fold").length
    expect(folds("stand")).toBeGreaterThan(0)
    expect(folds("sit")).toBeGreaterThan(folds("stand"))
  })

  it("gathers cloth at the waist when the torso bows", () => {
    const folds = (pose: CharacterSpec["pose"]["name"]) =>
      named(worn(pose, "home", { turn: 15, tilt: 0, lean: 0 }), "Waist fold").length
    expect(folds("stand")).toBe(0)
    expect(folds("bowDeep")).toBeGreaterThan(1)
  })

  it("sags a hanging sleeve and leaves a raised arm unsagged", () => {
    const hanging = named(worn("stand", "coat", { turn: 0, tilt: 0, lean: 0 }), "Hang fold")
    expect(hanging.length).toBeGreaterThan(0)
    for (const fold of hanging) {
      const points = ring(fold.d)
      const mid = points[Math.floor(points.length / 2)]!
      const ends = [points[0]!, points[points.length - 1]!]
      const chord = (ends[0]![1] + ends[1]![1]) / 2
      expect(mid[1]).toBeGreaterThan(chord)
    }
    expect(named(worn("cut", "coat", { turn: -20, tilt: 0, lean: 0 }), "Hang fold").length).toBeLessThan(hanging.length)
  })

  it("sews a zip and a pocket on a hoodie, a pocket on a jacket, and thickness at a hem", () => {
    const names = (outfit: CharacterSpec["look"]["outfit"]) =>
      figureOf(worn("stand", outfit, { turn: 0, tilt: 0, lean: 0 }))
        .pieces.flatMap((piece) => piece.strokes)
        .map((stroke) => stroke.name)
    expect(names("casual")).toEqual(expect.arrayContaining(["Zip", "Pocket", "Hem band"]))
    expect(names("blazer")).toEqual(expect.arrayContaining(["Pocket"]))
    expect(names("coat")).toEqual(expect.arrayContaining(["Pocket", "Hem band"]))
    expect(names("office")).toEqual(expect.arrayContaining(["Seam"]))
    expect(names("flightSuit")).toEqual(expect.arrayContaining(["Zip", "Seam"]))
    expect(names("schoolboy")).toEqual(expect.arrayContaining(["Seam", "Hem band"]))
  })

  it("paints a cel shadow on a bent fold", () => {
    const strokes = drawCharacter(
      worn("punch", "coat", { turn: 20, tilt: 0, lean: 0 }, { script: "dusk", light: 40 }),
      {
        w: 360,
        h: 640,
      },
    )
    const shadow = strokes.find((stroke) => stroke.name === "Elbow fold shadow")
    expect(shadow?.fill).toBe("shade")
    expect(shadow?.color).toBeDefined()
  })
})
