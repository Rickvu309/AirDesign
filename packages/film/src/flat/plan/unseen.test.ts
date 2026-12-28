import type { Hex, Move, NodeId, Resolved } from "@airdesign/doom"
import { expect, it } from "vitest"
import { type Directed, planOf } from "./plan.js"

const layer = (id: string, x: number): Resolved => ({
  id,
  type: "frame",
  box: { x, y: 400, w: 200, h: 100, rotation: 0, flipH: false, flipV: false },
  opacity: 1,
  fills: [],
  strokes: [],
  stroke: null,
  radius: [0, 0, 0, 0],
  effects: [],
  geometry: null,
  text: null,
  clip: false,
  mask: false,
  children: [],
})
const on = (id: string) => id as NodeId
const press: Move = { id: 1, at: 2, for: 0.5, press: true, to: { on: on("n:1") } }
const after: Move = { id: 1, after: { layer: on("n:2"), move: 1 }, plus: 1, for: 1, to: { x: 40 } }
const shot = {
  id: "s:1",
  size: { w: 1920, h: 1080 },
  ground: null,
  timing: { beats: 8 },
  names: {},
  color: (color) => color as Hex,
} satisfies Partial<Directed>
const clicks = (film: Directed) => planOf(film).shot.sounds?.filter(({ sound }) => sound === "click")

it("keeps the time of a layer that is hidden, without its sound", () => {
  const motion = { "n:3": { moves: [after] } }
  const layers = [layer("n:1", 100), layer("n:3", 900)]
  const hidden = { ...shot, layers, motion, unseen: { "n:2": { moves: [press] } } }
  const plan = planOf(hidden)
  expect(plan.spans).toEqual(new Map([["n:3", new Map([[1, { start: 3.5, end: 4.5 }]])]]))
  expect(plan.faults).toEqual([])
  expect(clicks(hidden)).toEqual([])
  const whole = { ...shot, layers: [...layers, layer("n:2", 500)], motion: { ...motion, ...hidden.unseen } }
  expect(clicks(whole)).toHaveLength(1)
})
