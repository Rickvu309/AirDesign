import type { Hex, Motion, Move, Resolved, Timing } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { checkShot } from "../../film.js"
import { hexOf } from "../hex.js"
import { moverOf } from "../motion.js"
import { type Directed, planOf } from "./plan.js"

const [white, blue] = [hexOf([255, 255, 255]), hexOf([34, 85, 255])]
const layer = (id: string, x: number, y: number, w: number, h: number, more: Partial<Resolved> = {}): Resolved => ({
  id,
  type: "frame",
  box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
  opacity: 1,
  fills: [{ kind: "solid", color: white, opacity: 1 }],
  strokes: [],
  stroke: null,
  radius: [8, 8, 8, 8],
  effects: [],
  geometry: null,
  text: null,
  clip: false,
  mask: false,
  children: [],
  ...more,
})

const button = layer("n:1", 100, 800, 200, 60, { fills: [{ kind: "solid", color: blue, opacity: 1 }] })
const card = layer("n:2", 600, 200, 800, 500, { children: [layer("n:3", 40, 40, 300, 50)] })
const pointer = layer("n:4", 1000, 900, 24, 24)

const says = (moves: Record<string, readonly Omit<Move, "id">[]>, more: Partial<Directed> = {}): Directed => ({
  id: "s:1",
  size: { w: 1920, h: 1080 },
  ground: null,
  layers: [button, card, pointer],
  timing: { beats: 8 },
  motion: Object.fromEntries(
    Object.entries(moves).map(([id, own]): [string, Motion] => [
      id,
      { moves: own.map((move, at) => ({ id: at + 1, ...move })) },
    ]),
  ),
  names: {},
  color: (color) => color as Hex,
  ...more,
})
const mark = (layerId: string, move?: number) => ({ layer: layerId as never, ...(move === undefined ? {} : { move }) })
const on = (id: string) => id as never

const nowIn = (said: Directed) => {
  const { shot } = planOf(said)
  const mover = moverOf(shot)
  return (id: string, beat: number) => mover.now(id, beat)
}

describe("when a move starts", () => {
  it("follows the move it is tied to, and keeps following when that one grows", () => {
    const tied = (long: number) =>
      planOf(
        says({
          "n:1": [{ at: 1, for: long }],
          "n:2": [{ after: mark("n:1"), plus: -0.5 }],
          "n:4": [{ before: mark("n:2", 1), for: 0.5 }],
        }),
      ).spans
    expect([...tied(2).values()].map((own) => own.get(1))).toEqual([
      { start: 1, end: 3 },
      { start: 2.5, end: 3.5 },
      { start: 2, end: 2.5 },
    ])
    expect(tied(4).get("n:4")!.get(1)).toEqual({ start: 4, end: 4.5 })
  })

  it("stops at a circle and names it", () => {
    const { faults } = planOf(says({ "n:1": [{ after: mark("n:2") }], "n:2": [{ after: mark("n:1") }] }))
    expect(faults.map(({ why }) => why)).toContain("circle")
  })
})

describe("where a layer is", () => {
  it("shows an entrance's start from the beginning and ends in the design", () => {
    const now = nowIn(says({ "n:2": [{ at: 2, for: 1, from: { y: 60, opacity: 0 } }] }))
    expect(now("n:2", 0)).toMatchObject({ y: 60, opacity: 0 })
    expect(now("n:2", 3)).toMatchObject({ y: 0, opacity: 1 })
  })

  it("counts every place from the design, however many moves came before", () => {
    const now = nowIn(
      says({
        "n:2": [
          { at: 1, to: { x: 100 } },
          { at: 3, to: { x: 200 } },
        ],
      }),
    )
    expect(now("n:2", 0).x).toBe(0)
    expect(now("n:2", 2.5).x).toBe(100)
    expect(now("n:2", 4).x).toBe(200)
  })

  it("returns to where it was, as often as asked", () => {
    const now = nowIn(says({ "n:1": [{ at: 1, for: 0.5, to: { scale: 0.9 }, back: true, repeat: 1 }] }))
    expect([1.5, 2, 2.5, 3].map((beat) => now("n:1", beat).scale)).toEqual([0.9, 1, 0.9, 1])
  })

  it("meets a layer where that one is at that moment", () => {
    const { where } = planOf(
      says({
        "n:1": [{ at: 0, for: 1, to: { x: 300 } }],
        "n:4": [{ at: 2, for: 1, to: { on: on("n:1"), y: 10 }, press: true }],
      }),
    )
    const { x, y } = where("n:4", 3)!.node.box
    expect([x, y]).toEqual([1000, 900])
    const [, , , , left, top] = where("n:4", 3)!.matrix
    expect([left + 12, top + 12]).toEqual([500, 840])
  })

  it("grows a card out of a button: same box at the start, the button out of sight from then on", () => {
    const said = says({ "n:2": [{ at: 3, for: 1, from: { as: on("n:1") } }] })
    const { where, shot } = planOf(said)
    const start = where("n:2", 3)!
    expect(start.node.box).toMatchObject({ w: 200, h: 60 })
    expect(start.matrix.slice(4)).toEqual([100, 800])
    expect(start.node.fills).toMatchObject([{ color: blue }])
    const now = moverOf(shot)
    expect([2.9, 3, 5].map((beat) => now.now("n:1", beat).opacity)).toEqual([1, 0, 0])
    expect([3, 4].map((beat) => now.now("n:3", beat).opacity)).toEqual([0, 1])
    expect(where("n:2", 4)!.matrix.slice(4)).toEqual([600, 200])
  })
})

describe("what carries on from the shot before", () => {
  const next = says(
    { "n:2": [{ at: 0, for: 1.5, feel: "heavy", from: { as: on("n:1") } }] },
    { layers: [card], id: "s:2" },
  )
  const before = says({}, { layers: [button, pointer] })

  it("hands a layer of that shot to the drawing as one pair", () => {
    const { shot, faults } = planOf(next, before)
    expect(shot.same).toMatchObject({ pairs: [{ from: "n:1", to: "n:2", at: 0, beats: 1.5, ease: "heavy" }] })
    expect(faults).toEqual([])
  })

  it("carries each pair at its own time, and no longer than the shot lasts", () => {
    const own = (from: string, at: number, long: number) => [{ at, for: long, from: { as: on(from) } }]
    const { shot } = planOf(
      says({ "n:2": own("n:1", 0, 1), "n:5": own("n:4", 7.5, 2) }, { layers: [card, layer("n:5", 0, 0, 9, 9)] }),
      before,
    )
    expect(shot.same?.pairs).toMatchObject([
      { from: "n:1", to: "n:2", at: 0, beats: 1 },
      { from: "n:4", to: "n:5", at: 7.5, beats: 0.5 },
    ])
  })

  it("joins the way it was told to when nothing is carried", () => {
    const join = { how: "push", side: "left", for: 0.8 } as const
    const { shot } = planOf(says({}, { layers: [card], timing: { beats: 8, join } }), before)
    expect([shot.join, shot.same]).toEqual([{ how: "push", side: "left", beats: 0.8, ease: "soft" }, undefined])
  })

  it("pairs layers of one name when the shots join by matching", () => {
    const join = { how: "match", for: 1 } as const
    const named = says({}, { layers: [card], timing: { beats: 8, join }, names: { "n:2": "Panel", "n:3": "Go" } })
    const { shot } = planOf(named, { ...before, names: { "n:1": "Go", "n:4": "Pointer" } })
    expect(shot.same?.pairs).toEqual([{ from: "n:1", to: "n:3" }])
  })

  it("says so when the layer is in neither shot", () => {
    expect(planOf(next).faults).toMatchObject([{ why: "gone-layer", layer: "n:2", names: "n:1" }])
  })
})

it("takes the camera close to a layer, stays inside the design and comes back", () => {
  const camera = [
    { at: 0, x: 960, y: 540, w: 1920 },
    { at: 2, see: on("n:1"), fill: 0.5, for: 1, feel: "guided" as const },
  ]
  const { shot } = planOf(says({}, { timing: { beats: 8, camera } }))
  expect(shot.camera.at(-1)).toEqual({ at: 3, x: 200, y: 830, w: 400, rotate: 0, ease: "guided" })
})

it("looks at a layer as it stands once it has arrived, however small it starts", () => {
  const camera = [{ at: 1, see: on("n:2"), fill: 0.5, for: 1 }]
  const { shot } = planOf(
    says({ "n:2": [{ at: 1, for: 3, from: { scale: 0, x: 900 } }] }, { timing: { beats: 8, camera } }),
  )
  expect(shot.camera.at(-1)).toMatchObject({ x: 1000, y: 500, w: expect.closeTo(16_000 / 9) })
})

it("looks where a layer stands when it can be seen already and moves in later", () => {
  const camera = [{ at: 0, see: on("n:2"), fill: 1 }]
  const { shot } = planOf(says({ "n:2": [{ at: 6, from: { x: -400 } }] }, { timing: { beats: 8, camera } }))
  expect(shot.camera).toMatchObject([{ x: 600, w: expect.closeTo(8_000 / 9) }])
})

it("lets one look follow another without a clash, however their beats are written", () => {
  const camera = [
    { at: 0.8, for: 0.9, see: on("n:1") },
    { at: 1.7, for: 1, see: on("n:2") },
  ]
  expect(planOf(says({}, { timing: { beats: 8, camera } })).faults).toEqual([])
})

it("goes on from where the camera is when one look starts inside another, and says so", () => {
  const camera = [
    { at: 1, x: 400, y: 300, w: 800, for: 2, feel: "even" as const },
    { at: 2, x: 960, y: 540, w: 1920, for: 1 },
  ]
  const { shot, faults } = planOf(says({}, { timing: { beats: 8, camera } }))
  const [first, held, last] = shot.camera.slice(-3) as { at: number; w: number }[]
  expect([first!.at, held!.at, last!.at]).toEqual([1, 2, 3])
  expect(held!.w).toBeGreaterThan(800)
  expect(held!.w).toBeLessThan(1920)
  expect(faults).toMatchObject([{ why: "clash" }])
})

it("names a trip that is wiped out by the next move, not one that is as good as over", () => {
  const trip = { at: 1, for: 3, feel: "even" as const, to: { x: 400 }, back: true }
  const cut = (at: number) =>
    planOf(says({ "n:1": [trip, { at, for: 1, to: { x: 20 } }] })).faults.map(({ why }) => why)
  expect(cut(1.1)).toEqual(["clash"])
  expect(cut(5)).toEqual(["clash"])
  expect(cut(6.9)).toEqual([])
})

it("names what two moves of a layer both change, and the move that was still going", () => {
  const moves = [
    { at: 0, for: 2, to: { x: 40, scale: 2, y: 90 } },
    { at: 0.5, for: 0.4, to: { y: 0, scale: 1 } },
    { at: 1, for: 2, to: { opacity: 0 } },
    { at: 1.4, for: 1, to: { opacity: 1, scale: 1 } },
  ]
  const { faults } = planOf(says({ "n:3": moves }))
  expect(faults.filter(({ why }) => why === "clash")).toMatchObject([
    { move: 2, other: 1, names: "y, scale" },
    { move: 4, other: 3, names: "opacity" },
  ])
})

it("brings back what a layer holds, and hides what it became again, when it returns", () => {
  const back = { at: 2, for: 1, to: { as: on("n:1") }, back: true }
  const now = nowIn(says({ "n:2": [{ at: 0, for: 1, from: { as: on("n:1") } }, back] }))
  expect([2, 3, 4].map((beat) => now("n:3", beat).opacity)).toEqual([1, 0, 1])
  expect([1.5, 3.5].map((beat) => now("n:1", beat).opacity)).toEqual([0, 0])
})

it("presses where the pointer lands, with a click", () => {
  const { presses, shot } = planOf(says({ "n:4": [{ at: 1, for: 1, to: { on: on("n:1") }, press: true }] }))
  expect(presses).toEqual([{ at: 2, x: 200, y: 830, on: "n:1", by: "n:4", move: 1 }])
  expect(shot.sounds).toMatchObject([{ at: 2, sound: "click", layer: "n:4", move: 1 }])
})

it("turns the ground when a move ends, out of the layer it names, and sends a ring from every press", () => {
  const said = says(
    {
      "n:1": [{ at: 1, for: 0.5, to: { scale: 0.9 } }],
      "n:4": [{ after: mark("n:1"), for: 0.5, to: { on: on("n:2") }, press: true }],
    },
    {
      timing: {
        beats: 8,
        ground: {
          look: "dots",
          colors: [white, blue],
          turns: [
            { after: mark("n:1", 1), plus: 0.25, for: 0, colors: [blue, white], layer: on("n:1") },
            { at: 6, colors: [`${blue}80` as Hex, white], side: "left", feel: "even" },
            { after: mark("n:9"), colors: [white, blue], layer: on("n:9") },
          ],
        },
      },
    },
  )
  const { shot, presses, faults } = planOf(said)
  const [press] = presses
  expect(shot.ground).toEqual({
    kind: "moving",
    look: "dots",
    colors: [white, blue],
    waves: [{ at: 2, x: press!.x, y: press!.y }],
    turns: [
      {
        at: 1.75,
        beats: 0.01,
        ease: "soft",
        colors: [blue, white],
        from: { x: expect.closeTo(110), y: expect.closeTo(803), w: expect.closeTo(180), h: expect.closeTo(54) },
      },
      { at: 6, beats: 1, ease: "even", colors: [blue, white], side: "left" },
      { at: 0, beats: 1, ease: "soft", colors: [white, blue] },
    ],
  })
  expect(faults).toEqual(["still-layer", "gone-layer"].map((why) => ({ why, layer: "", names: "n:9" })))
  expect(() => {
    checkShot(shot)
  }).not.toThrow()
})

it("turns the ground at once with a cut, and tells of turns that nobody sees or that meet", () => {
  const turned = (...turns: readonly object[]) => {
    const ground = { look: "plain", colors: [white], turns: turns.map((turn) => ({ colors: [blue], ...turn })) }
    const { shot, faults } = planOf(says({}, { timing: { beats: 8, ground } as Timing }))
    return { ground: shot.ground, faults: faults.map(({ why }) => why) }
  }
  expect(turned({ at: 2, feel: "cut" }, { at: 3 })).toMatchObject({
    ground: { turns: [{ beats: 0.01 }, { beats: 1 }] },
    faults: [],
  })
  expect(turned({ at: 8 }).faults).toEqual(["turn-late"])
  expect(turned({ at: 2, for: 0.5 }, { at: 1, for: 2 }).faults).toEqual(["turn-clash"])
})
