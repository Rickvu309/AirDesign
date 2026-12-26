import { expect, it } from "vitest"
import { beatsAlone } from "../index.js"
import type { Doom, Node } from "../index.js"

const nothing = { nodes: new Map(), children: new Map() } as unknown as Doom
const lasts = (move: object, chars = "One two\nthree") =>
  beatsAlone(nothing, { id: "n:1", type: "shape", text: { chars }, motion: { moves: [{ id: 1, ...move }] } } as never)!
    .moves[0]!.for

it("says how long each move of a layer lasts, and none of what it shows", () => {
  const move = {
    id: 2,
    after: { layer: "n:2", move: 1 },
    plus: 1,
    press: true,
    to: { text: "Secret", x: 4 },
    sound: "hit",
  }
  const node = { id: "n:1", type: "shape", motion: { depth: 2, moves: [move] } } as unknown as Node
  const alone = beatsAlone(nothing, node)
  expect(alone).toEqual({ moves: [{ id: 2, after: move.after, plus: 1, for: 1 }] })
  expect(beatsAlone(nothing, { ...node, motion: alone } as Node)).toEqual(alone)
  expect(beatsAlone(nothing, { id: "n:1", type: "shape" } as unknown as Node)).toBeUndefined()
})

it("counts what comes one after another, there and back, again and in any order", () => {
  expect(lasts({ for: 2, back: true, repeat: 1 })).toBe(8)
  expect(lasts({ steps: [{ at: 3 }, { at: 1 }] })).toBe(3)
  expect(lasts({ by: "word", every: 0.5 })).toBe(2)
  expect(lasts({ by: "letter", every: 0.5 })).toBe(6)
  expect(lasts({ by: "line", every: 0.5 })).toBe(1.5)
  expect(lasts({ every: 0.5, from: { mask: true } })).toBe(1.5)
  expect(lasts({ by: "word", every: 1, order: "middle" })).toBe(2)
  expect(lasts({ by: "word", every: 1, order: "edges" })).toBe(2)
  expect(lasts({ by: "letter", every: 1, part: { words: "two" } })).toBe(3)
  expect(lasts({ by: "letter", every: 1, part: { words: "gone" } })).toBe(1)
  expect(lasts({ for: 200, repeat: 9 })).toBe(256)
})
