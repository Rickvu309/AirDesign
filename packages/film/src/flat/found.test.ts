import { expect, it } from "vitest"
import type { ResolvedPaint } from "@airdesign/doom"
import { layer } from "../testing/flat-film.js"
import { geistFace, laidText } from "../testing/laid-text.js"
import { foundIn } from "./found.js"
import { hexOf } from "./hex.js"
import type { FlatShot } from "./shot.js"

const paint: ResolvedPaint = { kind: "solid", color: hexOf([20, 20, 20]), opacity: 1 }
const words = laidText(await geistFace(), [["Hello"]], { id: "words", size: 80, wide: 400 })
const shot: FlatShot = {
  id: "one",
  beats: 8,
  size: { w: 1000, h: 500 },
  ground: null,
  layers: [
    layer("photo", [600, 100, 300, 300], {
      fills: [{ kind: "image", asset: "far-away", opacity: 1 } as ResolvedPaint],
    }),
    layer("card", [0, 0, 500, 250], { fills: [paint], children: [words] }),
  ],
  motion: {
    card: [
      {
        keys: [
          { at: 0, x: 0 },
          { at: 4, x: 0 },
          { at: 5, x: 500 },
        ],
      },
    ],
  },
  camera: [{ at: 0, x: 500, y: 250, w: 1000 }],
}

it("finds every layer where it stands, with no letters or photos loaded", () => {
  const seen = foundIn(shot, 1, { x: 0.2, y: 0.2 })
  expect(seen.hit).toEqual({ slot: 1 })
  expect(seen.layers.map(({ id }) => id)).toEqual(["photo", "card", "words"])
  expect(seen.boxes[0]!.x).toBeCloseTo(0.6)
  expect(seen.boxes[0]!.height).toBeCloseTo(0.6)
  expect(foundIn(shot, 7, { x: 0.2, y: 0.2 }).hit).toBeNull()
  expect(foundIn(shot, 7, { x: 0.9, y: 0.4 }).hit).toEqual({ slot: 1 })
})

it("finds the layers of both shots in the middle of a join", () => {
  const before = { ...shot, id: "first", layers: [layer("old", [0, 0, 1000, 500], { fills: [paint] })], motion: {} }
  const joined = { ...shot, before, join: { how: "push" as const, beats: 2, ease: "even" as const } }
  const shots = new Set(foundIn(joined, 0.1, { x: 0, y: 0 }).layers.map((each) => each.shot))
  expect(shots).toEqual(new Set(["first", "one"]))
})
