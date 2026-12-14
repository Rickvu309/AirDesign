import { describe, expect, it } from "vitest"
import { type CharacterSpec, drawCharacter, figureOf } from "./character.js"
import { sheetBase } from "./testing/sheet.js"
import { type Touch, touches } from "./touch.js"

const spec = (over: Partial<CharacterSpec>): CharacterSpec => ({ ...sheetBase, ...over })
const at = (turn: number) => ({ turn, tilt: 0, lean: 0 })
const gap = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!)

describe("a hand that touches", () => {
  it("offers a cheek, a shoulder and a hand, on oneself or on a partner", () => {
    expect([...touches].sort()).toEqual(
      ["cheek", "hand", "partnerCheek", "partnerHand", "partnerShoulder", "shoulder"].sort(),
    )
  })

  for (const touch of touches)
    it(`rests the palm on the ${touch} for every build and turn`, { timeout: 60_000 }, () => {
      for (const build of ["child", "teen", "adult", "elderly"] as const)
        for (const turn of [0, 35, 90, -60]) {
          const { marks } = figureOf(spec({ look: { ...sheetBase.look, build }, view: at(turn), touch }))
          expect(gap(marks.rightPalm!, marks.touch!), `${touch} ${build} ${String(turn)}`).toBeLessThan(0.12)
        }
    })

  it("draws a second person only for a partner's touch", () => {
    const names = (touch: Touch) => drawCharacter(spec({ touch }), { w: 300, h: 600 }).map(({ name }) => name)
    const palms = (touch: Touch) => names(touch).filter((name) => name === "Left palm").length
    expect(palms("cheek")).toBe(1)
    expect(palms("partnerShoulder")).toBe(2)
    expect(figureOf(spec({ touch: "partnerShoulder" })).marks.partnerRightShoulder).toBeDefined()
  })

  it("lays the touching hand open with each finger drawn", () => {
    const fingers = (touch?: Touch) =>
      drawCharacter(spec(touch === undefined ? {} : { touch }), { w: 300, h: 600 }).filter(({ name }) =>
        name.startsWith("Right index finger"),
      ).length
    expect(fingers()).toBe(0)
    expect(fingers("cheek")).toBe(1)
  })

  it("keeps a pose's own right arm when the person names its joints", () => {
    const joints = { rightShoulder: [10, 0, 10], rightElbow: [10, 0, 0] } as const
    const named = figureOf(spec({ touch: "cheek", pose: { name: "stand", joints } })).marks
    const plain = figureOf(spec({ pose: { name: "stand", joints } })).marks
    expect(gap(named.rightWrist!, plain.rightWrist!)).toBeLessThan(0.001)
  })

  it("frames the touch in a hands close-up", () => {
    const strokes = drawCharacter(spec({ shot: "hands", touch: "cheek" }), { w: 400, h: 400 })
    expect(strokes.some(({ name }) => name === "Right palm")).toBe(true)
  })
})
