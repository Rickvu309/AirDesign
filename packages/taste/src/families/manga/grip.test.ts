import { describe, expect, it } from "vitest"
import { type CharacterSpec, drawCharacter, figureOf } from "./character.js"
import { fingerChains } from "./hands.js"
import { type HeldName, gripAt, handFor } from "./held.js"
import { sheetBase } from "./testing/sheet.js"

const spec = (over: Partial<CharacterSpec>): CharacterSpec => ({ ...sheetBase, ...over })
const closeUp = (right: HeldName, turn: number) =>
  drawCharacter(
    spec({
      shot: "hands",
      view: { turn, tilt: 0, lean: 0 },
      holding: { right },
    }),
    { w: 400, h: 400 },
  ).map(({ name }) => name)
const titleOf = (kind: string) => `${kind.charAt(0).toUpperCase()}${kind.slice(1).replaceAll("-", " ")}`

describe("a hand shaped to what it holds", () => {
  it("names a hand for every held prop and keeps the fist for handles", () => {
    expect(handFor("cup")).toBe("wrap")
    expect(handFor("mug")).toBe("wrap")
    expect(handFor("pen")).toBe("pinch")
    expect(handFor("chopsticks")).toBe("pinch")
    expect(handFor("phone")).toBe("cradle")
    expect(handFor("book")).toBe("cradle")
    expect(handFor("katana")).toBe("grip")
    expect(handFor("umbrella-closed")).toBe("grip")
  })

  it("curls the wrap hand around a cup's width, not into the palm", () => {
    const tips = (shape: "wrap" | "grip") =>
      fingerChains(shape)
        .slice(0, 4)
        .map((chain) => chain.at(-1)!)
    const reach = (shape: "wrap" | "grip") => Math.min(...tips(shape).map(([x]) => x))
    expect(reach("wrap")).toBeLessThan(reach("grip") - 0.15)
  })

  it("holds the pen between the thumb tip and the index tip", () => {
    const chains = fingerChains("pinch")
    const [index, thumb] = [chains[0]!.at(-1)!, chains[4]!.at(-1)!]
    const wrist = {
      at: [0, 0, 0] as const,
      turn: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ] as const,
    }
    const grip = gripAt("left", { wrist, hand: 1, view: { turn: 0, tilt: 0, lean: 0 }, shape: "pinch" })
    for (const tip of [index, thumb]) expect(Math.hypot(...tip.map((v, i) => v - grip[i]!))).toBeLessThan(0.15)
  })

  for (const kind of ["cup", "mug", "phone", "pen", "chopsticks", "book"] as const)
    it(`draws the ${kind} between the hand's palm side and its fingers at some turn`, () => {
      const split = [-35, 0, 35, 90].filter((turn) => {
        const names = closeUp(kind, turn)
        const prop = names.indexOf(titleOf(kind))
        const hand = names.flatMap((name, i) => (/^Right (palm|thumb|.* finger)$/.test(name) ? [i] : []))
        return Math.min(...hand) < prop && Math.max(...hand) > prop
      })
      expect(split.length, kind).toBeGreaterThan(0)
    })

  it("keeps a fist whole in front of a handle it closes on", () => {
    for (const turn of [-35, 0, 35, 90]) {
      const names = closeUp("katana", turn)
      const hand = names.flatMap((name, i) => (/^Right (palm|thumb|.* finger)$/.test(name) ? [i] : []))
      expect(Math.min(...hand), String(turn)).toBeGreaterThan(names.indexOf("Katana"))
    }
  })

  it("never splits a hand that holds nothing", () => {
    const names = drawCharacter(spec({ shot: "hands" }), { w: 400, h: 400 }).map(({ name }) => name)
    const palms = names.filter((name) => name === "Right palm")
    expect(palms).toHaveLength(1)
  })

  it("lifts a hanging arm to hold a cup, a phone or a book in front of the chest", () => {
    for (const right of ["cup", "phone", "book"] as const) {
      const { marks } = figureOf(spec({ holding: { right } }))
      expect(marks.rightWrist![1], right).toBeLessThan(marks.pelvis![1])
    }
  })

  it("keeps the grip mark on the hand that holds", () => {
    const { marks, pieces } = figureOf(spec({ holding: { right: "cup" } }))
    const cup = pieces.find(({ strokes }) => strokes[0]?.name === "Cup")!
    expect(cup).toBeDefined()
    expect(marks.rightGrip).toBeDefined()
  })

  it("closes a gripping left hand on the same hilt below the right, with one blade drawn", () => {
    for (const build of ["teen", "adult"] as const)
      for (const turn of [-45, 0, 45, 90]) {
        const { marks, pieces } = figureOf(
          spec({
            look: { ...sheetBase.look, build },
            pose: { name: "swordReady", joints: {} },
            holding: { right: "katana" },
            view: { turn, tilt: 0, lean: 0 },
          }),
        )
        const label = `${build} at ${String(turn)}`
        expect(
          pieces.filter(({ strokes }) => strokes[0]?.name === "Katana"),
          label,
        ).toHaveLength(1)
        const [left, right] = [marks.leftGrip!, marks.rightGrip!]
        expect(Math.hypot(left[0] - right[0], left[1] - right[1]), label).toBeLessThan(0.45)
      }
  })

  it("leaves the left hand empty when the left arm is posed by hand away from the hilt", () => {
    const { pieces } = figureOf(
      spec({
        pose: { name: "cut", joints: { leftShoulder: [10, 0, 40], leftElbow: [10, 0, 0] } },
        view: { turn: 0, tilt: 0, lean: 0 },
      }),
    )
    expect(pieces.filter(({ strokes }) => strokes[0]?.name === "Katana")).toHaveLength(1)
  })
})
