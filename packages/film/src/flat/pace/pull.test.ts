import { readMotion, readTiming } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { timesIn } from "../../layers.js"
import { geistFace, laidText } from "../../testing/laid-text.js"
import { button, card, mark, on, pointer, says } from "../../testing/told-shot.js"
import { hexOf } from "../hex.js"
import { type Directed, planOf } from "../plan/plan.js"
import { stagedOf } from "../see/staged.js"
import { toldOf } from "../see/told.js"

const timesOf = (directed: Directed) => timesIn([directed, says({}, { beats: 2 })], 120)[0]!
const pulledIn = (directed: Directed, wanted: string) => {
  const { moments, pulled } = timesOf(directed)
  const at = moments.findIndex(({ kind, name }) => `${kind} ${name ?? ""}`.trim() === wanted)
  expect(moments.map(({ kind, name }) => `${kind} ${name ?? ""}`.trim())).toContain(wanted)
  const { roomOf, shift, ...lines } = pulled(moments[at]!)
  return {
    ...lines,
    roomOf,
    linesAt: (kind: "by" | "longer", value: number) => shift(kind, value, moments).lines,
    made: (kind: "by" | "longer", value: number) => shift(kind, value, moments),
  }
}
const box = { rotation: 0, flipH: false, flipV: false }
const spanIn = (directed: Directed, layer: string, move: number) => planOf(directed).spans.get(layer)!.get(move)!

const pressed = says(
  {
    [pointer]: [
      { at: 1, for: 1.5, to: { on: on(button) } },
      { with: mark(pointer, 1), plus: 1.6, for: 0.2, to: { on: on(button) }, press: true },
    ],
    [button]: [{ with: mark(pointer, 1), plus: 1.65, for: 0.1, to: { scale: 0.95 }, back: true }],
    [card]: [{ at: 3, for: 1, from: { opacity: 0, y: 80 } }],
  },
  { beats: 10, camera: [{ at: 0, after: mark(card), plus: 0.2, for: 1.4, see: on(card) }] },
)

describe("moving a moment by hand", () => {
  it("brings the pointer's way before a press, what the press opens and the camera that waits for it", () => {
    const { made } = pulledIn(pressed, "pressed Save button")
    const { directed, lines } = made("by", 1)
    for (const [layer, move, was] of [
      [pointer, 1, 1],
      [pointer, 2, 2.6],
      [button, 1, 2.65],
      [card, 1, 3],
    ] as const)
      expect(spanIn(directed, layer, move).start).toBeCloseTo(was + 1, 2)
    expect(planOf(directed).looks[0]!.start).toBeCloseTo(5.2, 2)
    expect(lines.every(({ comes }) => comes)).toBe(true)
  })

  it("moves what a press opens by itself, but never before the press", () => {
    const { roomOf, linesAt, made } = pulledIn(pressed, "comes Card B")
    expect(roomOf("by")).toMatchObject({ least: -0.2, stops: ["first", "end"] })
    expect(spanIn(made("by", 1).directed, pointer, 2).start).toBeCloseTo(2.6, 2)
    expect(linesAt("by", 1).map(({ comes }) => comes)).toEqual([false, true, true])
  })

  it("keeps a list that opens while the button springs back after the press", () => {
    const springs = says(
      {
        [button]: [{ at: 4, for: 0.1, to: { scale: 0.95 }, back: true, feel: "snappy", press: "own" }],
        [card]: [{ at: 4.4, for: 1, from: { opacity: 0 } }],
      },
      { beats: 10 },
    )
    const { directed } = pulledIn(springs, "pressed Save button").made("by", 1)
    expect(spanIn(directed, card, 1).start).toBeCloseTo(5.4, 2)
    const { least, stops } = pulledIn(springs, "comes Card B").roomOf("by")
    expect([4.4 + least >= 4, stops[0]]).toEqual([true, "first"])
  })

  it("stops early enough for the last picture to be seen, and longer at the end of the video", () => {
    const { roomOf } = pulledIn(pressed, "closer Card B")
    expect(5.6 + roomOf("by").most).toBeCloseTo(10 - 0.8, 1)
    const { moments, pulled } = timesIn([pressed], 120)[0]!
    expect(5.6 + pulled(moments.at(-1)!).roomOf("by").most).toBeCloseTo(10 - 3, 1)
  })

  it("takes longer or shorter from its start on, what waits for it follows, and a quick press stays quick", () => {
    const { roomOf, made, slows } = pulledIn(pressed, "pressed Save button")
    expect(slows).toBe(true)
    const { directed } = made("longer", 1)
    expect(spanIn(directed, pointer, 1)).toEqual({ start: 1, end: 3.5 })
    const press = spanIn(directed, pointer, 2)
    expect(press.start).toBeCloseTo(3.6, 2)
    expect(press.end - press.start).toBeCloseTo(0.2, 2)
    expect(spanIn(directed, card, 1).start).toBeCloseTo(4, 2)
    expect(1.5 + roomOf("longer").least).toBeGreaterThanOrEqual(0.69)
    expect(roomOf("longer").stops[0]).toBe("follow")
  })

  it("takes a drag as one: the pointer, what it holds, its shadow, and the numbers that change on the way", () => {
    const goes = { at: 1, for: 4, to: { x: 500 } }
    const [shade, tree] = [
      { ...says({}, { beats: 2 }).layers[0]!, id: "n:5", box: { ...box, x: 280, y: 300, w: 400, h: 600 } },
      { ...says({}, { beats: 2 }).layers[0]!, id: "n:6", box: { ...box, x: 300, y: 200, w: 300, h: 300 } },
    ]
    const hand = { ...says({}, { beats: 2 }).layers[2]!, box: { ...box, x: 500, y: 400, w: 60, h: 60 } }
    const own = says(
      {
        [pointer]: [goes],
        "n:5": [goes],
        "n:6": [goes, { at: 5, for: 0.6, from: { scale: 1.1 } }],
        [card]: [{ at: 2, for: 2, from: { count: 3 } }],
      },
      { beats: 14 },
    )
    const drag = { ...own, layers: [own.layers[1]!, shade!, tree!, hand], names: { ...own.names, "n:6": "Tree" } }
    const { made } = pulledIn(drag, "moves Tree")
    const { directed } = made("longer", 2)
    for (const layer of [pointer, "n:5", "n:6"]) expect(spanIn(directed, layer, 1)).toEqual({ start: 1, end: 7 })
    expect(spanIn(directed, "n:6", 2).start).toBeCloseTo(7, 2)
    expect(spanIn(directed, card, 1)).toEqual({ start: 2.5, end: 5.5 })
    expect(spanIn(made("by", 2).directed, card, 1)).toEqual({ start: 4, end: 6 })
  })

  it("keeps the camera's looks in their order and off each other", () => {
    const camera = [
      { at: 2, for: 1.4, see: on(card) },
      { at: 5, for: 1.4, w: 1920 },
    ]
    const { roomOf, made } = pulledIn(says({}, { beats: 12, camera }), "closer Card B")
    expect(2 + 1.4 + roomOf("by").most).toBeCloseTo(5, 1)
    const { directed } = made("by", roomOf("by").most)
    expect(planOf(directed).faults).toEqual([])
    expect(directed.timing.camera![1]).toEqual(camera[1])
    const stored = { beats: 12, camera, shapes: { tall: { camera: [{ at: 2, for: 1.4, w: 700 }] } } }
    const { camera: wide, shapes } = made("by", 1).timing(stored)
    expect([wide![0]!.at, wide![1]!.at, shapes!.tall!.camera![0]!]).toEqual([3, 5, { at: 3, for: 1.4, w: 700 }])
  })

  it("never pulls a camera move so early that the shot opens with it", () => {
    const { roomOf, made } = pulledIn(
      says({}, { beats: 12, camera: [{ at: 2, for: 1.4, see: on(card) }] }),
      "closer Card B",
    )
    const { least, stops } = roomOf("by")
    expect(stops[0]).toBe("start")
    expect(planOf(made("by", least).directed).looks[0]!.opens).toBe(false)
  })

  it("pulls the second press of a button away from the first, and its own sound with it", () => {
    const press = { for: 0.1, to: { scale: 0.95 }, back: true, press: "own" } as const
    const sounds = [
      { play: "click", at: 2.1 },
      { play: "click", at: 4.3 },
      { play: "ding", at: 7 },
    ] as const
    const twice = says(
      {
        [button]: [
          { at: 2, ...press },
          { after: mark(button, 1), plus: 2, ...press },
        ],
      },
      { beats: 10, sounds },
    )
    const { moments, pulled } = timesOf(twice)
    const last = pulled(moments.at(-1)!)
    const { directed } = last.shift("by", 1, moments)
    expect(spanIn(directed, button, 1).start).toBe(2)
    expect(spanIn(directed, button, 2).start).toBeCloseTo(spanIn(twice, button, 2).start + 1, 2)
    expect(directed.timing.sounds!.map(({ at }) => at)).toEqual([2.1, 5.3, 7])
    const { least, stops } = last.roomOf("by")
    expect([spanIn(twice, button, 2).start + least >= spanIn(twice, button, 1).end - 0.1, stops[0]]).toEqual([
      true,
      "first",
    ])
  })

  it("lets the camera wait for what it goes to, and gives it the time of a slow drift", () => {
    const camera = [
      { at: 3.2, for: 1.4, see: on(card) },
      { at: 4.6, for: 3, see: on(card), fill: 0.9, feel: "even" as const },
      { at: 8, for: 1.4, w: 1920 },
    ]
    const comes = { [card]: [{ at: 2, for: 1, from: { opacity: 0 } }] }
    const { roomOf, made } = pulledIn(says(comes, { beats: 12, camera }), "comes Card B")
    const { most, stops } = roomOf("by")
    expect(most).toBeCloseTo(2, 1)
    expect(stops).toEqual(["start", "next"])
    const { looks } = planOf(made("by", 1.5).directed)
    expect(looks.map(({ start, end }) => [start, end])).toEqual([
      [4.7, 6.1],
      [6.1, 7.6],
      [8, 9.4],
    ])
  })

  it("writes values a file can hold at every place it can reach", () => {
    const { moments, pulled } = timesOf(pressed)
    for (const moment of moments) {
      const { slows, roomOf, shift } = pulled(moment)
      for (const kind of slows ? (["by", "longer"] as const) : (["by"] as const)) {
        const { least, most } = roomOf(kind)
        for (const value of [least, least / 2, most / 2, most]) {
          const { directed } = shift(kind, value, moments)
          for (const motion of Object.values(directed.motion)) expect(readMotion(motion)).toBeDefined()
          expect(readTiming(directed.timing)).toBeDefined()
          expect(planOf(directed).faults).toEqual([])
        }
      }
    }
  })

  it("writes only times into the stored moves, so that a place or a look of another format stays", () => {
    const camera = [{ ...pressed.timing.camera![0]!, w: 700 }]
    const { made } = pulledIn(pressed, "comes Card B")
    const { motion, timing } = made("by", 1)
    const stored = { [card]: { moves: [{ id: 1, at: 3, for: 1, from: { opacity: 0, y: 20 } }] } }
    expect(motion(stored)[card]!.moves[0]).toEqual({ id: 1, at: 4, for: 1, from: { opacity: 0, y: 20 } })
    const other = [{ at: 7, for: 1.4, w: 900 }]
    const own = { ...pressed.timing, camera: other, shapes: { tall: { camera } } }
    expect(timing(own)).toEqual(own)
  })

  it("leaves words long enough to be read", async () => {
    const face = await geistFace()
    const text = "Know where the shade falls first"
    const laid = laidText(face, [[text]], { id: "n:7", size: 90, color: hexOf([17, 17, 17]), wide: 1600 })
    const line = { ...laid, box: { ...laid.box, x: 160, y: 400, rotation: 0, flipH: false, flipV: false } }
    const leaves = [
      { at: 0, for: 1, from: { opacity: 0 } },
      { at: 8, for: 1, to: { opacity: 0 } },
    ]
    const shot = says({ "n:7": leaves }, { beats: 14 })
    const { roomOf, made } = pulledIn({ ...shot, layers: [...shot.layers, line] }, "leaves")
    const { least, stops } = roomOf("by")
    expect(stops[0]).toBe("read")
    const shortAt = (by: number) =>
      toldOf(stagedOf([made("by", by).directed, says({}, { beats: 2 })], 120), 120, [0])[0]!.short
    expect(shortAt(least)).toEqual([])
    expect(shortAt(least - 0.5)).toHaveLength(1)
  })
})
