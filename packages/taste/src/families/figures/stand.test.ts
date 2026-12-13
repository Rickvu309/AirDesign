import { describe, expect, it } from "vitest"

import { figureProblems } from "./checks.js"
import { paintFigure } from "./paint.js"
import { readScene } from "./scene.js"

type Raw = Readonly<Record<string, unknown>>

const box = (name: string, at: readonly number[], size: readonly number[], tone = "structure"): Raw => ({
  name,
  kind: "box",
  tone,
  at,
  size,
})
const cyl = (name: string, at: readonly number[], radius: number, height: number, tone = "structure"): Raw => ({
  name,
  kind: "cylinder",
  tone,
  at,
  radius,
  height,
})

const gears: readonly Raw[] = [
  cyl("Input pad", [-36, 0, 0], 8, 4),
  cyl("Output pad", [12, 0, 0], 10, 4),
  cyl("Input shaft", [-36, 0, 4], 3, 10),
  cyl("Output shaft", [12, 0, 4], 3, 10),
  cyl("Pinion", [-36, 0, 14], 12, 8, "subject"),
  cyl("Wheel", [12, 0, 14], 36, 6, "lit"),
  cyl("Pinion cap", [-36, 0, 22], 5, 3),
  cyl("Wheel cap", [12, 0, 20], 8, 3),
]
const raised = (parts: readonly Raw[]) =>
  parts.map((part) => ({ ...part, at: [...(part.at as number[]).slice(0, 2), (part.at as number[])[2]! + 8] }))
const plate = box("Base plate", [-90, -50, 0], [180, 100, 8], "base")
const feet = [-80, 80].flatMap((x) =>
  [-40, 40].map((y, at) => cyl(`Foot ${String(x)} ${String(at)}`, [x, y, -4], 5, 4, "base")),
)
const ruler = box("Ruler strip", [-70, 38, 8], [100, 6, 0.8], "base")
const ticks = {
  name: "Ruler ticks",
  kind: "ticks",
  tone: "base",
  on: "Ruler strip",
  at: [-68, 44, 8.8],
  axis: "x",
  length: 96,
  every: 4,
  mark: -1.5,
}
const tag = [
  box("Label plate", [40, 36, 8], [36, 10, 0.8], "base"),
  ...[43, 73].map((x, at) => cyl(`Label screw ${String(at)}`, [x, 41, 8.8], 1.2, 0.5, "base")),
]
const onPlate = { parts: [plate, ...feet, ruler, ticks, ...tag, ...raised(gears)] }

const exchanger = (arrows: readonly Raw[]) => ({
  camera: { azimuth: 40, elevation: 30 },
  parts: [
    box("Saddle 1", [-80, -20, 0], [20, 40, 20]),
    box("Saddle 2", [60, -20, 0], [20, 40, 20]),
    { name: "Tube", kind: "rod", tone: "lit", axis: "x", at: [-100, 0, 30], length: 200, radius: 6 },
    {
      name: "Hot in",
      kind: "pipe",
      tone: "subject",
      radius: 4,
      points: [
        [-140, 0, 30],
        [-100, 0, 30],
      ],
    },
    {
      name: "Hot out",
      kind: "pipe",
      tone: "subject",
      radius: 4,
      points: [
        [100, 0, 30],
        [140, 0, 30],
      ],
    },
    box("Shell", [-60, -20, 20], [120, 40, 4], "structure"),
    cyl("Nozzle", [0, 14, 24], 5, 20),
    cyl("Nozzle cap", [0, 14, 44], 5, 3),
    { name: "Flow in", kind: "arrow", on: "Hot in", move: "forward" },
    { name: "Flow out", kind: "arrow", on: "Hot out", move: "forward" },
    ...arrows,
  ],
})
const portsOnly = exchanger([])
const workShown = exchanger([{ name: "Heat flow", kind: "arrow", tone: "lit", on: "Tube", through: "+x" }])

const codes = (raw: unknown, title = "") =>
  figureProblems(readScene(raw), { tail: 0.2, dot: 0.18 }, { work: 0 }, title).map(({ code }) => code)
const says = (raw: unknown, code: string) =>
  figureProblems(readScene(raw), { tail: 0.2, dot: 0.18 }).find((each) => each.code === code)?.says ?? ""
const removed = (raw: { readonly parts: readonly Raw[] }, says: string) => {
  const names = new Set([...says.split("from the figure block")[0]!.matchAll(/"([^"]+)"/g)].map(([, name]) => name))
  return { ...raw, parts: raw.parts.filter(({ name }) => !names.has(String(name))) }
}

describe("a figure that stands on a plate", () => {
  it("names the plate, its feet and its ruler as a stand, and the machine is clean once they go", () => {
    expect(codes(onPlate)).toEqual(["figure-stand"])
    const line = says(onPlate, "figure-stand")
    expect(line).toContain(`"Base plate" only holds the machine up`)
    expect(line).toContain("update({ target: figure, props })")
    for (const name of ["Foot -80 0", "Ruler strip", "Ruler ticks", "Label screw 1"])
      expect(line).toContain(`"${name}"`)
    expect(codes(removed(onPlate, line))).toEqual([])
  })

  it("keeps a plate the reader is told about, and the ground a well pipe goes below", () => {
    expect(codes({ ...onPlate, pins: [{ on: "Base plate", label: "Bench plate" }] })).toEqual([])
    expect(codes(onPlate, "The pinion turns the wheel on its plate")).toEqual([])
    const well = {
      parts: [
        ...onPlate.parts,
        {
          name: "Well pipe",
          kind: "pipe",
          tone: "subject",
          radius: 3,
          points: [
            [60, 30, 0],
            [60, 30, -60],
          ],
        },
      ],
    }
    expect(codes(well)).not.toContain("figure-stand")
  })
})

describe("a figure whose arrows only show the ports", () => {
  it("asks for an arrow on the lit part when every arrow is a flow in or out", () => {
    expect(codes(portsOnly)).toEqual(["figure-arrows-outside"])
    expect(says(portsOnly, "figure-arrows-outside")).toContain(`Add an arrow on "Tube"`)
    expect(codes(workShown)).toEqual([])
    const room = {
      w: 900,
      h: 500,
      pad: 6,
      shade: [],
      finish: { base: 0.92, structure: 0.78, subject: 0.65 },
      shadowReach: 0.3,
      litBody: 0.48,
      litShade: [-0.42, -0.19, 0.01, 0.22],
      marks: { tail: 0.2, dot: 0.18 },
    }
    for (const scene of [onPlate, portsOnly, workShown]) expect(paintFigure(readScene(scene), room).fits).toBe(true)
  })
})
