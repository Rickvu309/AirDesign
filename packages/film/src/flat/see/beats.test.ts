import type { Hex, Motion, Resolved, Timing } from "@airdesign/doom"
import { expect, it } from "vitest"
import { hexOf } from "../hex.js"
import type { Directed } from "../plan/plan.js"
import { beatsWorth } from "./beats.js"
import { stagedOf } from "./staged.js"

const rect = (id: string, x: number): Resolved => ({
  id,
  type: "frame",
  box: { x, y: 300, w: 200, h: 100, rotation: 0, flipH: false, flipV: false },
  opacity: 1,
  fills: [{ kind: "solid", color: hexOf([34, 85, 255]), opacity: 1 }],
  strokes: [],
  stroke: null,
  radius: [8, 8, 8, 8],
  effects: [],
  geometry: null,
  text: null,
  clip: false,
  mask: false,
  children: [],
})
const shot = (
  id: string,
  timing: Timing,
  layers: readonly Resolved[],
  motion: Record<string, Motion["moves"]>,
): Directed => ({
  id,
  size: { w: 1920, h: 1080 },
  ground: null,
  layers,
  timing,
  motion: Object.fromEntries(Object.entries(motion).map(([layer, moves]) => [layer, { moves }])),
  names: {},
  color: (color) => color as Hex,
})
const layer = (id: string) => id as never

const film = stagedOf(
  [
    shot("s:1", { beats: 6 }, [rect("button", 200), rect("hand", 1400)], {
      hand: [{ id: 1, at: 2, for: 1.5, to: { on: layer("button") }, press: true }],
    }),
    undefined,
    shot("s:3", { beats: 4 }, [rect("card", 600)], {}),
    shot("s:4", { beats: 4 }, [rect("plan", 900)], {
      plan: [{ id: 1, for: 2, from: { as: layer("card") } }],
    }),
  ],
  120,
)
const chosen = (most: number, shots = [0, 1, 2, 3]) =>
  beatsWorth(
    film.map((each, at) => (shots.includes(at) ? each : undefined)),
    most,
  ).map((seen) => `${String(seen.shot)} ${String(seen.beat)}`)

it("shows the first and last picture, the press, the middle of a move and the middle of a join", () => {
  expect(chosen(20)).toEqual(["0 0", "0 2.75", "0 3.5", "0 5.98", "2 0", "2 3.98", "3 0.9", "3 2", "3 3.98"])
})

it("keeps what a viewer would miss most when there is little room", () => {
  expect(chosen(3)).toEqual(["0 5.98", "2 3.98", "3 3.98"])
  expect(chosen(2, [3])).toEqual(["3 0.9", "3 3.98"])
})
