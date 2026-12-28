import { readMotion, type Resolved } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { timesIn } from "../../layers.js"
import { geistFace, laidText } from "../../testing/laid-text.js"
import { button, card, mark, on, pointer, says } from "../../testing/told-shot.js"
import { hexOf } from "../hex.js"
import { type Directed, planOf } from "../plan/plan.js"

const told = says(
  {
    [pointer]: [{ at: 1, for: 1, to: { on: on(button) }, press: true }],
    [card]: [
      { after: mark(pointer), plus: 2, for: 1.5, from: { opacity: 0, y: 80 } },
      {
        with: mark(card, 1),
        plus: 3,
        steps: [
          { at: 0, x: 0 },
          { at: 0.5, x: 40 },
          { at: 1.5, x: 0 },
        ],
      },
    ],
  },
  {
    beats: 12,
    camera: [{ at: 8, for: 2, see: on(card), fill: 0.9 }],
    sounds: [{ play: "ding", before: mark(card, 2) }],
  },
)
const timesOf = (directed: Directed) => timesIn([directed, says({}, { beats: 2 })], 120)[0]!
const spansOf = (directed: Directed) =>
  [...planOf(directed).spans].flatMap(([id, own]) =>
    [...own].map(([move, span]) => ({ id: `${id} ${String(move)}`, ...span })),
  )

describe("making a shot shorter", () => {
  it("takes the still moments first, so no move gets faster while there is still time to take", () => {
    const { still, paced } = timesOf(told)
    expect(still).toBeGreaterThan(2)
    const { directed } = paced(12 - 2, undefined)
    const longs = (all: ReturnType<typeof spansOf>) =>
      all.map(({ id, start, end }) => [id, Number((end - start).toFixed(2))])
    expect(directed.timing.beats).toBe(10)
    expect(longs(spansOf(directed))).toEqual(longs(spansOf(told)))
    expect(spansOf(directed).at(-1)!.start).toBeLessThan(spansOf(told).at(-1)!.start)
  })

  it("then makes moves faster, down to a time people can follow, and keeps everything in its order and inside the shot", () => {
    const { least, paced } = timesOf(told)
    const { directed } = paced(least, undefined)
    const [was, now] = [spansOf(told), spansOf(directed)]
    for (const { start, end } of now) {
      expect(end - start).toBeGreaterThan(0.69)
      expect(end).toBeLessThanOrEqual(least)
    }
    const order = (all: typeof was) => all.toSorted((one, other) => one.start - other.start).map(({ id }) => id)
    expect(order(now)).toEqual(order(was))
    expect(planOf(directed).faults).toEqual(planOf(told).faults)
  })

  it("moves a tied move, a camera look and a sound along with what they wait for", () => {
    const { least, clockFor, paced } = timesOf(told)
    const clock = clockFor(least)
    const made = planOf(paced(least, undefined).directed)
    const plan = planOf(told)
    for (const { id, start } of spansOf(told))
      expect(spansOf(paced(least, undefined).directed).find((each) => each.id === id)!.start).toBeCloseTo(
        clock(start),
        2,
      )
    expect(made.looks[0]!.start).toBeCloseTo(clock(plan.looks[0]!.start), 2)
    expect(made.looks[0]!.end).toBeCloseTo(clock(plan.looks[0]!.end), 2)
    expect(made.presses[0]!.at).toBeCloseTo(clock(plan.presses[0]!.at), 2)
    expect(paced(least, undefined).directed.motion[card]!.moves[0]).toHaveProperty("after")
  })

  it("gives at most one more half beat when asked again, and then stops", () => {
    let now = told
    const lengths = Array.from({ length: 6 }, () => {
      const times = timesOf(now)
      now = times.paced(times.least, undefined).directed
      return times.least
    })
    expect(lengths[0]! - lengths[1]!).toBeLessThanOrEqual(0.5)
    expect(new Set(lengths.slice(1)).size).toBe(1)
    expect(lengths.at(-1)!).toBeGreaterThan(3)
  })

  it("keeps a move whose partner is gone where it was, in a form a file can hold, and a lost sound as it was", () => {
    const lost = { layer: on("n:9") }
    const sounds = [{ play: "ding", after: lost, plus: 1 }]
    const { least, paced } = timesOf(
      says({ [card]: [{ after: lost, plus: 5, for: 1, to: { x: 9 } }] }, { beats: 10, sounds }),
    )
    const { motion, timing } = paced(least, undefined).directed
    expect(readMotion(motion[card])).toBeDefined()
    expect(motion[card]!.moves[0]).toEqual({ id: 1, at: expect.any(Number), for: expect.any(Number), to: { x: 9 } })
    expect(timing.sounds).toEqual(sounds)
  })

  it("keeps the camera of another format slow enough to follow", () => {
    const camera = [{ at: 5, for: 2, see: on(card) }]
    const own = says({ [card]: [{ at: 0, for: 1, to: { x: 9 } }] }, { beats: 12 })
    const stored = { ...own.timing, shapes: { tall: { camera } } }
    const made = timesIn([own, own], 120, [stored, undefined])[0]!
    const { shapes } = made.retimed(made.least).timing(stored)
    expect(shapes!.tall!.camera![0]!.for).toBeGreaterThanOrEqual(1.39)
  })

  it("never lets two moves that touch run into each other, whatever the length", () => {
    const camera = [
      { at: 0.829, for: 1.443, see: on(card), feel: "soft" as const },
      { at: 2.272, for: 1.7, w: 1920 },
      { at: 6.1, for: 2.3, see: on(button) },
    ]
    const own = says(
      {
        [card]: [
          { at: 3.3, for: 0.77, to: { x: 9 } },
          { at: 4.07, for: 1.21, to: { x: 40 } },
        ],
      },
      { beats: 11, camera },
    )
    const { least, paced } = timesOf(own)
    for (let beats = least; beats < 11; beats += 0.5)
      expect(planOf(paced(beats, undefined).directed).faults).toEqual([])
  })

  it("keeps the time of a layer that this format hides, and of a camera that waits for it", () => {
    const own = says({ [card]: [{ at: 0, for: 1, to: { x: 9 } }] }, { beats: 14 })
    const unseen = { "n:8": { moves: [{ id: 1, at: 5, for: 2 }] } }
    const camera = [{ at: 0, after: mark("n:8"), plus: 1, for: 2, see: on(card) }]
    const hides = { ...own, unseen, timing: { ...own.timing, camera } }
    const made = timesOf(hides)
    const { motion, timing } = made.retimed(made.least)
    expect(motion(unseen)["n:8"]!.moves[0]!.for).toBeGreaterThanOrEqual(0.69)
    expect(timing(hides.timing).camera![0]!.for).toBeGreaterThanOrEqual(1.39)
  })

  it("brings a sound that waits after its move along", () => {
    const own = says(
      { [card]: [{ at: 0, for: 4, from: { x: -900 }, sound: { play: "ding", plus: 4 } }] },
      { beats: 12 },
    )
    const { least, paced } = timesOf(own)
    const dings = (all: ReturnType<typeof paced>["shot"]) => all.sounds!.filter(({ sound }) => sound === "ding")
    expect(dings(planOf(own).shot)).toHaveLength(1)
    expect(dings(paced(least, undefined).shot)).toHaveLength(1)
  })

  it("never crushes a tour of several places, or a thing that swings to and fro", () => {
    const steps = [
      { at: 0, x: 0 },
      { at: 1, x: -800 },
      { at: 3, x: -800 },
      { at: 4, x: 400 },
      { at: 6, x: 400, y: -500 },
      { at: 8, x: 0, y: 0 },
    ]
    for (const move of [
      { at: 1, steps },
      { at: 1, for: 1, to: { scale: 1.1 }, back: true, repeat: 3 },
    ]) {
      const own = says({ [card]: [move] }, { beats: 16 })
      const { least, paced } = timesOf(own)
      const longIn = (beats: number) => {
        const [span] = spansOf(paced(beats, undefined).directed)
        return span!.end - span!.start
      }
      expect(longIn(16)).toBeCloseTo(8, 2)
      expect(longIn(12)).toBeCloseTo(8, 2)
      expect(longIn(least)).toBeGreaterThanOrEqual(8 / 1.5 - 0.02)
    }
    let again = says({ [card]: [{ at: 1, steps }] }, { beats: 16 })
    for (let round = 0; round < 6; round += 1) {
      const { least, paced } = timesOf(again)
      again = paced(least, undefined).directed
    }
    const [tour] = spansOf(again)
    expect(tour!.end - tour!.start).toBeGreaterThanOrEqual(5 * 0.35 * 2 - 0.02)
  })

  it("keeps the last picture standing while something slow goes on behind it", () => {
    const arrives = [{ at: 4, for: 1, from: { opacity: 0 } }]
    const camera = [{ at: 0.01, for: 13.9, w: 1700 }]
    const [closing] = timesIn([says({ [card]: arrives }, { beats: 14, camera })], 120)
    const { directed } = closing!.paced(closing!.least, undefined)
    expect(closing!.least - spansOf(directed)[0]!.end).toBeGreaterThanOrEqual(2.9)
  })

  it("keeps the last picture of a video standing", () => {
    const last = says({ [card]: [{ at: 0, for: 1, from: { opacity: 0 } }] }, { beats: 8 })
    const [closing] = timesIn([last], 120)
    expect(closing!.least).toBeGreaterThanOrEqual(3.5)
    expect(timesOf(last).least).toBeLessThan(2.5)
  })
})

it("names what happens in a shot by the things in it, and leaves the pointer out", () => {
  const { moments, stirs } = timesOf(told)
  expect(moments.map(({ kind, name }) => [kind, name])).toEqual([
    ["pressed", "Save button"],
    ["comes", "Card B"],
    ["moves", "Card B"],
    ["closer", "Card B"],
  ])
  expect(stirs[0]).toEqual({ start: 1, end: 2 })
})

it("says nothing about a camera that simply stands close from the start", () => {
  const { moments } = timesOf(says({}, { beats: 8, camera: [{ at: 0, see: on(button) }] }))
  expect(moments).toEqual([])
})

it("names the letters of one word as that word, and a word with a picture for a letter by its layer", async () => {
  const face = await geistFace()
  const written = (id: string, text: string, x: number) => {
    const laid = laidText(face, [[text]], { id, size: 200, color: hexOf([17, 17, 17]), wide: 700 })
    return { ...laid, box: { ...laid.box, x, y: 300, rotation: 0, flipH: false, flipV: false } }
  }
  const long = (text: string) =>
    face.shaped({ family: "Geist", weight: 600, style: "normal", variations: "" }, 200, text).wide
  const tree = {
    ...says({}, { beats: 2 }).layers[0]!,
    id: "n:9",
    box: { ...told.layers[0]!.box, w: 90, h: 90, y: 350 },
  }
  const comes = [{ at: 1, for: 1, from: { opacity: 0 } }]
  const saidWith = (gap: number, between: readonly Resolved[]) => {
    const layers = [written("n:7", "Plot", 200), ...between, written("n:8", "line", 200 + long("Plot") + gap)]
    const shot = { ...says({ "n:8": comes }, { beats: 8 }), layers, names: { "n:8": "Name right" } }
    return timesOf(shot).moments.map(({ said, name }) => said ?? name)
  }
  expect(saidWith(0, [])).toEqual(["Plotline"])
  expect(saidWith(56, [])).toEqual(["line"])
  const middle = 200 + long("Plot") + 10
  expect(saidWith(110, [{ ...tree, box: { ...tree.box, x: middle } }])).toEqual(["Name"])
})
