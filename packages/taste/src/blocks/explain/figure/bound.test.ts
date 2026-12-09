import { describe, expect, it } from "vitest"

import { BlockPropertyError } from "../../../tree/index.js"
import { figureCaps, paintFigure, readScene, type Tally } from "../../../families/figures/index.js"
import { viseScene } from "./sample.js"
import { frameScene, trayScene } from "./testing/scenes.js"
import { balls, column, lattice, links, pile, profiles, pulleys, rings, studs, zigzag } from "./testing/worst.js"

const room = {
  w: 1680,
  h: 560,
  pad: 6,
  shade: [
    "{opacity.figure.shade.0}",
    "{opacity.figure.shade.1}",
    "{opacity.figure.shade.2}",
    "{opacity.figure.shade.3}",
  ],
  litBody: 0.85,
  litShade: [0.55, 0.64, 0.72, 0.79],
  marks: { tail: 0.2, dot: 0.18 },
} as const

function painted(raw: unknown) {
  const tally: Tally = { work: 0, limit: figureCaps.steps }
  try {
    const { layers, fits } = paintFigure(readScene(raw), room, tally)
    if (!fits) return { work: tally.work, refusal: "more layers than a figure holds", layers: 0 }
    return { work: tally.work, refusal: undefined, layers: layers.length }
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    return { work: tally.work, refusal: error.message, layers: 0 }
  }
}

const lines = (count: number) => ({
  parts: [
    { name: "Board", kind: "box", tone: "lit", at: [0, 0, 0], size: [4000, 4000, 4] },
    ...Array.from({ length: Math.ceil(count / 200) }, (_, at) => ({
      name: `Scale ${String(at)}`,
      kind: "ticks",
      on: "Board",
      tone: "base",
      at: [10, at * 20 + 10, 4],
      axis: "x",
      length: Math.min(200, count - at * 200) - 1,
      every: 1,
      mark: 5,
    })),
  ],
})

const dots = (count: number) => ({
  parts: [
    { name: "Board", kind: "box", tone: "lit", at: [0, 0, 0], size: [400, 400, 4] },
    ...Array.from({ length: count / 60 }, (_, at) => ({
      name: `Grid ${String(at)}`,
      kind: "dots",
      on: "Board",
      tone: "base",
      at: [10, at * 30 + 10, 4],
      columns: 60,
      rows: 1,
      gap: 6,
    })),
  ],
})

describe("the figure painter is bounded by counted steps, not by the clock", () => {
  it("refuses the reviewer's 100 and 200 cylinders that pass through each other, naming two of them, in few steps", () => {
    for (const count of [100, 200]) {
      const { work, refusal } = painted(pile(count))
      expect(refusal).toMatch(/"S\d+" (and "S\d+" pass through each other|sinks [\d.]+ into "S\d+")/)
      expect(work).toBeLessThan(figureCaps.steps / 1000)
    }
  })

  for (const [name, raw] of Object.entries({ vise: viseScene, tray: trayScene, frame: frameScene }))
    it(`draws the ${name} well inside the steps a figure may take`, () => {
      const { work, refusal } = painted(raw)
      expect(refusal).toBeUndefined()
      expect(work).toBeLessThan(figureCaps.steps * 0.2)
    })

  const atCaps = {
    "200 discs stacked so every pair overlaps on screen": column(figureCaps.parts),
    "200 studs and boxes on one plate": studs(figureCaps.parts),
    "25 pairs of interlocked frames that need splitting": links(figureCaps.parts / 8),
    "199 rings on one plate": rings(figureCaps.parts),
    [`${String(figureCaps.lines)} tick marks`]: lines(figureCaps.lines),
    [`${String(figureCaps.dots)} dots`]: dots(figureCaps.dots),
    [`${String(figureCaps.parts)} turned pulleys of three pieces each, stacked`]: pulleys(figureCaps.parts),
    [`${String(figureCaps.parts)} balls in a touching grid`]: balls(figureCaps.parts),
    [`pipes of ${String(figureCaps.route)} points bent at every point`]: zigzag(6),
    "pipes woven over and under a lattice of rods": lattice(20, 5),
  }
  for (const [name, raw] of Object.entries(atCaps))
    it(`draws ${name} within the steps, or refuses it`, () => {
      const { work, refusal, layers } = painted(raw)
      expect(layers).toBeLessThanOrEqual(figureCaps.layers)
      if (refusal === undefined) expect(work).toBeLessThanOrEqual(figureCaps.steps)
      else expect(refusal).toMatch(/wrap around each other|takes too long|more layers than a figure holds/)
    })

  for (const [name, raw] of Object.entries({
    [`${String(figureCaps.parts)} turned pulleys`]: pulleys(figureCaps.parts),
    [`${String(figureCaps.parts)} balls`]: balls(figureCaps.parts),
    "six pipes bent at every point": zigzag(6),
    "26 turned parts of 24-point profiles, which held the API's thread past 2 s": profiles(26),
  }))
    it(`stops drawing ${name} at the step cap and says it takes too long`, () => {
      const { work, refusal } = painted(raw)
      expect(refusal).toMatch(/takes too long to draw/)
      expect(work).toBeLessThanOrEqual(figureCaps.steps * 1.05)
    })

  it("refuses round parts that pass through each other, and more pieces than a figure draws, in few steps", () => {
    const heap = {
      parts: Array.from({ length: figureCaps.parts }, (_, at) => ({
        name: `B${String(at)}`,
        kind: "ball",
        tone: at === 0 ? "lit" : "base",
        at: [(at % 10) * 3, Math.floor(at / 10) * 3, 0],
        radius: 4,
      })),
    }
    const crowded = painted(heap)
    expect(crowded.refusal).toMatch(/"B\d+" and "B\d+" pass through each other/)
    expect(crowded.work).toBeLessThan(figureCaps.steps / 1000)
    const woven = painted(lattice(20, 12))
    expect(woven.refusal).toMatch(/more than 600 solid pieces/)
    expect(woven.work).toBe(0)
  })

  it("refuses a figure one past the line and dot caps before it paints", () => {
    expect(painted(lines(figureCaps.lines + 10)).refusal).toMatch(/at most 2,400 ticks/)
    expect(painted(dots(figureCaps.dots + 60)).refusal).toMatch(/at most 600 dots/)
  })

  it("refuses a figure whose drawing passes the steps it may take", () => {
    const scene = readScene(viseScene)
    const { work } = paintFigure(scene, room)
    expect(() => paintFigure(scene, room, { work: 0, limit: work - 1 })).toThrow(/takes too long to draw/)
    expect(paintFigure(scene, room, { work: 0, limit: work }).work).toBe(work)
  })

  it("names the parts of a cycle it could not order within the steps", () => {
    const turned = readScene({ ...viseScene, camera: { azimuth: -150, elevation: 25 } })
    expect(() => paintFigure(turned, room, { work: 0, limit: 0 })).toThrow(
      /"(Moving jaw|Guide rail 1|Workpiece)", "(Moving jaw|Guide rail 1|Workpiece)" and "(Moving jaw|Guide rail 1|Workpiece)" wrap around each other too often to put in depth order in time: split one/,
    )
  })
})
