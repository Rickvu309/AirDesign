import { describe, expect, it } from "vitest"

import { BlockPropertyError } from "../../../tree/index.js"
import { figureCaps, paintFigure, readScene } from "../../../families/figures/index.js"
import { pumpScene } from "./testing/pump.js"
import { hardScenes, machineScene } from "./testing/rounds.js"
import { azimuths, elevations, misordered, room } from "./testing/zbuffer.js"

type Raw = Record<string, unknown>

const refusal = (raw: unknown): string => {
  try {
    paintFigure(readScene(raw), room)
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
  return "accepted"
}

const plate: Raw = { name: "Plate", kind: "box", tone: "lit", at: [-50, -50, 0], size: [100, 100, 10] }
const pipe = (points: readonly (readonly number[])[], more: Raw = {}): Raw => ({
  name: "Line",
  kind: "pipe",
  tone: "subject",
  points,
  radius: 4,
  ...more,
})
const turned = (profile: unknown, more: Raw = {}): Raw => ({
  name: "Knob",
  kind: "turned",
  tone: "subject",
  at: [0, 0, 10],
  axis: "z",
  profile,
  ...more,
})
const { title: _title, subtitle: _subtitle, ...pump } = pumpScene
const scenes: Readonly<Record<string, unknown>> = { pump, ...hardScenes }

describe("round parts and pipes", () => {
  it("reads the hand pump of at least 40 parts with turned parts, a ball, pipes and one lit part", () => {
    const scene = readScene(pump)
    expect(scene.parts.filter((part) => !("on" in part)).length).toBeGreaterThanOrEqual(40)
    expect(new Set(scene.parts.map(({ kind }) => kind))).toEqual(
      new Set(["box", "cylinder", "turned", "ball", "pipe", "ticks", "needle"]),
    )
    expect(scene.parts.filter((part) => part.tone === "lit" && !("on" in part))).toHaveLength(1)
  })

  for (const [name, raw] of Object.entries(scenes))
    for (const apart of [0, 1])
      it(
        `paints the ${name} scene ${apart === 0 ? "assembled" : "taken apart"} back to front at 24 azimuths and 5 elevations`,
        { timeout: 240_000 },
        () => {
          const scene = readScene({ ...(raw as Raw), pose: { apart } })
          const faults = azimuths.flatMap((azimuth) =>
            elevations.flatMap((elevation) => misordered(scene, azimuth, elevation)),
          )
          expect(faults).toEqual([])
        },
      )

  it("refuses a pipe through a box and names both, and draws a pipe that ends on its face", () => {
    expect(
      refusal({
        parts: [
          plate,
          pipe([
            [0, -80, 5],
            [0, 80, 5],
          ]),
        ],
      }),
    ).toMatch(/"Plate" and "Line" pass through each other/)
    expect(
      refusal({
        parts: [
          plate,
          pipe([
            [0, 0, 10],
            [0, 0, 80],
            [60, 0, 80],
          ]),
        ],
      }),
    ).toBe("accepted")
    expect(
      refusal({
        parts: [
          plate,
          pipe([
            [-90, 0, 5],
            [-50, 0, 5],
          ]),
        ],
      }),
    ).toBe("accepted")
  })

  it("refuses a turned part, a ball or a collar that sinks into another part, and names both", () => {
    expect(
      refusal({
        parts: [
          plate,
          turned([
            [-2, 8],
            [20, 8],
          ]),
        ],
      }),
    ).toMatch(/"Plate" and "Knob" pass through each other/)
    expect(
      refusal({
        parts: [
          plate,
          turned([
            [0, 8],
            [20, 8],
          ]),
        ],
      }),
    ).toBe("accepted")
    expect(
      refusal({ parts: [plate, { name: "Ball", kind: "ball", tone: "base", at: [0, 0, 19], radius: 10 }] }),
    ).toMatch(/"Plate" and "Ball" pass through each other/)
    expect(refusal({ parts: [plate, { name: "Ball", kind: "ball", tone: "base", at: [0, 0, 20], radius: 10 }] })).toBe(
      "accepted",
    )
    const clamped = pipe(
      [
        [-40, 0, 20],
        [40, 0, 20],
      ],
      { collars: [{ at: 0.5, radius: 12, length: 4 }] },
    )
    expect(refusal({ parts: [plate, clamped] })).toMatch(/"Plate" and "Line" pass through each other/)
  })

  it("refuses a pipe that passes through itself", () => {
    const knot = pipe([
      [-40, 0, 30],
      [40, 0, 30],
      [40, 30, 30],
      [0, 30, 30],
      [0, -30, 30],
    ])
    expect(refusal({ parts: [plate, knot] })).toMatch(/"Line" passes through itself/)
  })

  it("refuses every number out of its bounds and names the field", () => {
    const bad = [Number.NaN, Number.POSITIVE_INFINITY, -1, 1e9]
    for (const value of bad) {
      const place = value === -1 ? -1e9 : value
      expect(
        refusal({
          parts: [
            plate,
            turned([
              [0, value],
              [10, 8],
            ]),
          ],
        }),
      ).toMatch(/"Knob" profile point 1 radius is a number/)
      expect(
        refusal({
          parts: [
            plate,
            turned([
              [place, 8],
              [10, 8],
            ]),
          ],
        }),
      ).toMatch(/"Knob" profile point 1 position is a number/)
      expect(
        refusal({ parts: [plate, { name: "Ball", kind: "ball", tone: "base", at: [0, 0, 30], radius: value }] }),
      ).toMatch(/"Ball" radius is a number/)
      expect(
        refusal({
          parts: [
            plate,
            pipe([
              [0, 0, 10],
              [0, place, 80],
            ]),
          ],
        }),
      ).toMatch(/"Line" points point 2 y is a number/)
      expect(
        refusal({
          parts: [
            plate,
            pipe(
              [
                [0, 0, 10],
                [0, 0, 80],
              ],
              { radius: value },
            ),
          ],
        }),
      ).toMatch(/"Line" radius is a number/)
      expect(
        refusal({
          parts: [
            plate,
            pipe(
              [
                [0, 0, 10],
                [0, 0, 80],
              ],
              { bend: value },
            ),
          ],
        }),
      ).toMatch(/"Line" bend is/)
      expect(
        refusal({
          parts: [
            plate,
            pipe(
              [
                [0, 0, 10],
                [0, 0, 80],
              ],
              { collars: [{ at: value, radius: 6, length: 4 }] },
            ),
          ],
        }),
      ).toMatch(/"Line" collars 1 at is a number from 0 to 1/)
    }
  })

  it("refuses a profile of one point, a profile that runs backwards and a profile with no volume", () => {
    expect(refusal({ parts: [plate, turned([[0, 8]])] })).toMatch(/"Knob" profile point is a list of 2 to 24/)
    expect(
      refusal({
        parts: [
          plate,
          turned([
            [0, 8],
            [10, 8],
            [4, 6],
          ]),
        ],
      }),
    ).toMatch(/"Knob" profile positions only rise: point 3 at 4 comes after 10/)
    expect(
      refusal({
        parts: [
          plate,
          turned([
            [0, 0],
            [10, 0],
          ]),
        ],
      }),
    ).toMatch(/"Knob" profile has no volume/)
    expect(refusal({ parts: [plate, turned(Array.from({ length: 25 }, (_, at) => [at, 5]))] })).toMatch(/2 to 24/)
  })

  it("refuses a pipe that doubles back, a bend tighter than the pipe and a leg too short for its bend", () => {
    expect(
      refusal({
        parts: [
          plate,
          pipe([
            [0, 0, 40],
            [40, 0, 40],
            [0, 0, 40.0001],
          ]),
        ],
      }),
    ).toMatch(/"Line" turns back on itself at point 2/)
    expect(
      refusal({
        parts: [
          plate,
          pipe(
            [
              [0, 0, 40],
              [40, 0, 40],
            ],
            { bend: 5 },
          ),
        ],
      }),
    ).toMatch(/"Line" bend is the radius its centre line turns on, at least 1.5 times the pipe radius of 4/)
    expect(
      refusal({
        parts: [
          plate,
          pipe([
            [0, 0, 40],
            [3, 0, 40],
            [3, 40, 40],
          ]),
        ],
      }),
    ).toMatch(/"Line" has no room to bend at point 2/)
    expect(
      refusal({
        parts: [
          plate,
          pipe([
            [0, 0, 40],
            [0, 0, 40],
            [3, 40, 40],
          ]),
        ],
      }),
    ).toMatch(/points 1 and 2 are the same point/)
    expect(
      refusal({ parts: [plate, pipe(Array.from({ length: 25 }, (_, at) => [at * 50, (at % 2) * 50, 40]))] }),
    ).toMatch(/2 to 24/)
  })

  it("refuses collars off the pipe, on a bend, overlapping or no wider than the pipe", () => {
    const bent = (collars: unknown) => ({
      parts: [
        plate,
        pipe(
          [
            [-40, 0, 40],
            [40, 0, 40],
            [40, 80, 40],
          ],
          { collars },
        ),
      ],
    })
    expect(refusal(bent([{ at: 0, radius: 6, length: 4 }]))).toMatch(/collar 1 of "Line" runs past the end/)
    expect(refusal(bent([{ at: 0.5, radius: 6, length: 4 }]))).toMatch(/collar 1 of "Line" sits on a bend/)
    expect(
      refusal(
        bent([
          { at: 0.2, radius: 6, length: 10 },
          { at: 0.22, radius: 6, length: 10 },
        ]),
      ),
    ).toMatch(/collars 1 and 2 of "Line" overlap/)
    expect(refusal(bent([{ at: 0.2, radius: 4, length: 4 }]))).toMatch(
      /"Line" collar 1 radius is wider than the pipe's 4/,
    )
    expect(refusal(bent([{ at: 0.2, radius: 6, length: 4 }]))).toBe("accepted")
  })

  it("refuses keys a new kind does not take and names them", () => {
    expect(
      refusal({
        parts: [
          plate,
          turned(
            [
              [0, 8],
              [10, 8],
            ],
            { colour: "red" },
          ),
        ],
      }),
    ).toMatch(/drop colour/)
    expect(
      refusal({
        parts: [
          plate,
          pipe(
            [
              [0, 0, 10],
              [0, 0, 80],
            ],
            { collars: [{ at: 0.5, radius: 6, length: 4, bolts: 6 }] },
          ),
        ],
      }),
    ).toMatch(/"Line" collars 1 takes at, radius and length; drop bolts/)
    expect(
      refusal({ parts: [plate, { name: "Ball", kind: "ball", tone: "base", at: [0, 0, 30], radius: 5, steps: 9 }] }),
    ).toMatch(/drop steps/)
  })

  it(`keeps the pump and a 30-part machine with 6 pipes well under ${String(figureCaps.layers)} layers`, () => {
    const machine = readScene(machineScene)
    expect(machine.parts).toHaveLength(30)
    expect(machine.parts.filter(({ kind }) => kind === "pipe")).toHaveLength(6)
    for (const scene of [readScene(pump), machine]) {
      const tally = { work: 0, limit: figureCaps.steps }
      const { layers } = paintFigure(scene, room, tally)
      expect(layers.length).toBeLessThanOrEqual(figureCaps.layers * 0.45)
      expect(tally.work).toBeLessThan(figureCaps.steps * 0.35)
    }
  })
})
