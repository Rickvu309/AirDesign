import type { Scene } from "./machines.js"

type Raw = Readonly<Record<string, unknown>>
type At = readonly [number, number, number]

const box = (name: string, at: At, size: At, tone = "structure"): Raw => ({ name, kind: "box", tone, at, size })
const cyl = (name: string, at: At, radius: number, height: number, tone = "structure"): Raw => ({
  name,
  kind: "cylinder",
  tone,
  at,
  radius,
  height,
})

const carRope = (x: number) => box("Car rope", [x, -1, 140], [2, 2, 120], "subject")

const lift = (rope: Raw): Scene => ({
  camera: { azimuth: 40, elevation: 25 },
  parts: [
    box("Base plate", [-100, -50, -8], [200, 100, 8], "base"),
    ...[-90, 90].flatMap((x) => [-40, 40].map((y) => cyl(`Post ${String(x)} ${String(y)}`, [x, y, 0], 4, 300))),
    box("Top beam", [-100, -50, 300], [200, 100, 6]),
    box("Motor", [-20, -15, 306], [40, 30, 30], "subject"),
    box("Cheek front", [-6, -12, 230], [12, 4, 70]),
    box("Cheek back", [-6, 8, 230], [12, 4, 70]),
    { name: "Sheave", kind: "rod", tone: "subject", axis: "y", at: [0, -8, 260], length: 16, radius: 30 },
    cyl("Car rail", [-45, -30, 0], 3, 300),
    box("Car", [-60, -25, 60], [30, 50, 80], "subject"),
    box("Car shoe", [-48, -27, 100], [6, 2, 10]),
    rope,
    cyl("Weight rail", [45, -23, 0], 3, 300),
    box("Counterweight", [30, -20, 100], [30, 40, 60], "lit"),
    box("Weight rope", [30, -1, 160], [2, 2, 100], "subject"),
  ],
})

export const elevator = lift(carRope(-32))
export const tagged = { ...elevator, parts: [...elevator.parts, box("Car lamp post", [-50, -10, 140], [2, 2, 12])] }
export const looseRope = lift(carRope(-33))

const gears = (pinion: number): Scene => ({
  camera: { azimuth: 125, elevation: 32 },
  parts: [
    box("Base plate", [-90, -50, -8], [180, 100, 8], "base"),
    cyl("Input pad", [-36, 0, 0], 8, 4),
    cyl("Output pad", [12, 0, 0], 10, 4),
    cyl("Input shaft", [-36, 0, 4], 3, 10),
    cyl("Output shaft", [12, 0, 4], 3, 10),
    cyl("Pinion", [pinion, 0, 14], 12, 8, "subject"),
    { name: "Pinion teeth", kind: "knurl", tone: "structure", on: "Pinion", count: 12 },
    cyl("Wheel", [12, 0, 14], 36, 6, "lit"),
    { name: "Wheel teeth", kind: "knurl", tone: "structure", on: "Wheel", count: 36 },
    cyl("Pinion cap", [pinion, 0, 22], 5, 3),
    cyl("Wheel cap", [12, 0, 20], 8, 3),
  ],
})

export const meshed = gears(-36)
export const told = { ...meshed, pins: [{ on: "Pinion", label: "Pinion driven by the motor" }] }

export const spaced: Scene = {
  camera: { azimuth: 40, elevation: 30 },
  parts: [
    box("Base plate", [-80, -60, -8], [160, 120, 8], "base"),
    cyl("Hub", [0, 0, 0], 10, 20),
    cyl("Spacer", [0, 0, 20], 12, 3),
    cyl("Disc", [0, 0, 23], 40, 4, "lit"),
    cyl("Hub cap", [0, 0, 27], 8, 3),
    ...[0, 90, 180, 270].map((turn, at) =>
      cyl(
        `Bolt ${String(at + 1)}`,
        [30 * Math.cos((turn * Math.PI) / 180), 30 * Math.sin((turn * Math.PI) / 180), 27],
        2,
        2,
      ),
    ),
  ],
}
export const shortPinion = gears(-38)

export const hungRows = (count: number): Scene => ({
  parts: [
    box("Base plate", [0, -40, -8], [count * 40, 80, 8], "base"),
    ...Array.from({ length: count }, (_, at) => {
      const x = at * 40
      return [
        cyl(`Rail ${String(at + 1)}`, [x + 5, -30, 0], 3, 200),
        box(`Car ${String(at + 1)}`, [x, -25, 60], [30, 50, 80], at === 0 ? "lit" : "subject"),
        box(`Shoe ${String(at + 1)}`, [x + 2, -27, 100], [6, 2, 10]),
        box(`Rope ${String(at + 1)}`, [x + 14, -1, 140], [2, 2, 100]),
      ]
    }).flat(),
  ],
})
