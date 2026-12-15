import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, sketchAt } from "../../../catalog/index.js"
import { BlockPropertyError } from "../../../tree/index.js"
import { deck, laidBlock } from "../../../testing/laid-block.js"
import { formats, styles } from "../../../variables/index.js"
import { viseScene } from "./sample.js"
import { pumpScene } from "./testing/pump.js"

type Node = { readonly name?: string; readonly props?: Record<string, unknown>; readonly children?: readonly Node[] }

const flat = (node: Node): readonly Node[] => [node, ...(node.children ?? []).flatMap(flat)]
const drawn = (props: Record<string, unknown>) => flat(block("figure", { ...viseScene, ...props }, deck) as Node)
const named = (nodes: readonly Node[], name: string) => nodes.filter((node) => node.name === name)
const strokeOf = (node: Node | undefined) => JSON.stringify((node?.props?.strokes as unknown[] | undefined)?.[0])
const accent = JSON.stringify({ kind: "solid", color: { var: "accent1" } })

const refusal = (props: Record<string, unknown>) => {
  try {
    drawn(props)
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
  return "accepted"
}

describe("a figure a person studies", () => {
  it("lights the part highlight names, takes the light off the part that had it, and quiets the rest", () => {
    const before = drawn({})
    expect(strokeOf(named(before, "Lead screw edge")[0])).toBe(accent)
    const after = drawn({ highlight: "Moving jaw" })
    expect(strokeOf(named(after, "Moving jaw edge")[0])).toBe(accent)
    expect(strokeOf(named(after, "Lead screw edge")[0])).not.toBe(accent)
    expect(strokeOf(named(after, "Bench plate edge")[0])).not.toBe(strokeOf(named(before, "Bench plate edge")[0]))
  })

  it("lights every part of the group highlight names", () => {
    const nodes = drawn({ highlight: "handle" })
    for (const name of ["Lead screw edge", "Handle bar 1 edge"]) expect(strokeOf(named(nodes, name)[0])).toBe(accent)
    expect(strokeOf(named(nodes, "Moving jaw edge")[0])).not.toBe(accent)
  })

  it("refuses a highlight or a pin that names nothing, with the names it could have been", () => {
    expect(refusal({ highlight: "Lead scre" })).toMatch(/"Lead scre".*could be "Lead screw"/)
    expect(refusal({ pins: [{ on: "Movng jaw", label: "Clamps the work" }] })).toMatch(
      /pin 1.*"Movng jaw".*could be "Moving jaw"/,
    )
    expect(refusal({ pins: [{ on: "Moving jaw", label: "Clamps‮the work" }] })).toMatch(/pin 1 label/)
    expect(refusal({ pins: [{ on: "Moving jaw", label: "Clamps", at: [0, 0, 0] }] })).toMatch(/drop at/)
  })

  it("names each pinned part beside the machine with a line to the part, and finds nothing wrong", () => {
    const pins = [
      { on: "Moving jaw", label: "Clamps the work" },
      { on: "Lead screw", label: "One turn moves the jaw 2 mm" },
      { on: "Bench plate", label: "Bench plate" },
    ]
    const laid = laidBlock("figure", { ...viseScene, pins })
    expect(laid.problems).toEqual([])
    const figure = laid.boxes.get("Figure")!
    for (const { on } of pins) {
      for (const name of [`Point: ${on}`, `Label: ${on}`, `Leader: ${on}`]) expect(laid.names).toContain(name)
      const label = laid.boxes.get(`Label: ${on}`)!
      expect(label.x).toBeGreaterThanOrEqual(figure.x)
      expect(label.x + label.w).toBeLessThanOrEqual(figure.x + figure.w)
      expect(label.y).toBeGreaterThanOrEqual(figure.y)
      expect(label.y + label.h).toBeLessThanOrEqual(figure.y + figure.h)
    }
  })

  it("keeps a named figure whole at the least size a person can resize it to", () => {
    const pins = [
      { on: "Moving jaw", label: "Clamps the work" },
      { on: "Lead screw", label: "One turn moves the jaw 2 mm" },
      { on: "Fixed jaw", label: "Fixed jaw" },
      { on: "Handle hub", label: "Handle turns the screw" },
      { on: "Bench plate", label: "Bolted to the bench" },
    ]
    const sizingAt = (room?: { readonly w: number }) =>
      (
        block("figure", { ...viseScene, pins }, { ...deck, ...(room && { room }) }).props as {
          sizing: { minW: number; minH: number }
        }
      ).sizing
    const { minW } = sizingAt()
    const { minH } = sizingAt({ w: minW })
    const laid = laidBlock("figure", { ...viseScene, pins }, { ...deck, room: { w: minW, h: minH } })
    expect(laid.problems).toEqual([])
    const figure = laid.boxes.get("Figure")!
    for (const { on } of pins) {
      const label = laid.boxes.get(`Label: ${on}`)!
      expect(label.x).toBeGreaterThanOrEqual(figure.x)
      expect(label.x + label.w).toBeLessThanOrEqual(figure.x + figure.w)
      expect(label.y + label.h).toBeLessThanOrEqual(figure.y + figure.h + 0.5)
    }
  })

  it("fits a named figure in an 800 px box beside a board, with its labels in one column", () => {
    const pins = [
      { on: "Moving jaw", label: "Clamps the work" },
      { on: "Lead screw", label: "One turn moves the jaw 2 mm" },
      { on: "Fixed jaw", label: "Fixed jaw" },
      { on: "Handle hub", label: "Handle turns the screw" },
      { on: "Bench plate", label: "Bolted to the bench" },
    ]
    const room = { w: 800, h: 640 }
    const sizing = (block("figure", { ...viseScene, pins }, { ...deck, room }).props as { sizing: { minW: number } })
      .sizing
    expect(sizing.minW).toBeLessThanOrEqual(room.w)
    const laid = laidBlock("figure", { ...viseScene, pins }, { ...deck, room })
    expect(laid.problems).toEqual([])
    const figure = laid.boxes.get("Figure")!
    expect(figure.w).toBeLessThanOrEqual(room.w)
    const labels = pins.map(({ on }) => laid.boxes.get(`Label: ${on}`)!)
    expect(new Set(labels.map(({ x }) => x)).size).toBe(1)
    for (const label of labels) {
      expect(label.x).toBeGreaterThanOrEqual(figure.x)
      expect(label.x + label.w).toBeLessThanOrEqual(figure.x + figure.w)
      expect(label.y + label.h).toBeLessThanOrEqual(figure.y + figure.h + 0.5)
    }
    const byTop = labels.toSorted((a, b) => a.y - b.y)
    for (let at = 1; at < byTop.length; at++)
      expect(byTop[at]!.y).toBeGreaterThanOrEqual(byTop[at - 1]!.y + byTop[at - 1]!.h)
  })

  it("leaves out the label of a part hidden at this angle and keeps each other label on its own part", () => {
    const nodes = drawn({
      pins: [
        { on: "Washer 1", label: "Washer under the bolt" },
        { on: "Moving jaw", label: "Clamps the work" },
      ],
    })
    expect(named(nodes, "Label: Washer 1")).toEqual([])
    expect(JSON.stringify(named(nodes, "Label: Moving jaw")[0])).toContain("Clamps the work")
  })

  it("draws no header unless asked, and keeps the header a figure saved before carries", () => {
    expect(named(drawn({}), "Title")).toEqual([])
    const saved = drawn({ title: "One turn moves the jaw 2 mm", subtitle: "Bench vise" })
    expect(named(saved, "Title")).toHaveLength(1)
    expect(named(saved, "Subtitle")).toHaveLength(1)
  })

  it(
    "never refuses on height when its own header grows, in every style on a wide or a standard slide",
    { timeout: 120_000 },
    () => {
      const long =
        "The lever drives the piston rod, which draws water up the inlet and out of the spout on every stroke"
      for (const scene of [viseScene, pumpScene])
        for (const { theme } of styles)
          for (const { size } of formats)
            for (const title of [pumpScene.title, long])
              expect(() =>
                block("figure", { ...scene, title, subtitle: pumpScene.subtitle }, { theme, size }),
              ).not.toThrow()
    },
  )

  it("refuses a part named twice and more than seven names", () => {
    expect(
      refusal({
        pins: [
          { on: "Moving jaw", label: "Jaw" },
          { on: "Moving jaw", label: "Again" },
        ],
      }),
    ).toMatch(/pin 2 names "Moving jaw" again/)
    const names = ["Moving jaw", "Lead screw", "Fixed jaw", "Body", "Anvil", "Handle hub", "Guide rail 1", "Workpiece"]
    expect(refusal({ pins: names.map((on) => ({ on, label: on })) })).toMatch(
      /up to 7.*name the parts the slide is about/,
    )
  })

  it("keeps the drawing's frame in place while the figure turns", () => {
    const pins = [{ on: "Moving jaw", label: "Clamps the work" }]
    const frames = [25, 105].map((azimuth) =>
      laidBlock("figure", { ...viseScene, pins, camera: { azimuth, elevation: 50 } }).boxes.get("Figure"),
    )
    expect(frames[1]).toEqual(frames[0])
  })

  it("sketches the drawing a redraw would lay, at the frame's size, with colours resolved", () => {
    const frame = { w: 900, h: 500 }
    const origin = { block: "figure", props: { ...viseScene, camera: { azimuth: 10, elevation: 40 } } }
    const sketch = sketchAt(origin as doom.Props["origin"], deck, frame)!
    expect(sketch.pieces.length).toBeGreaterThan(100)
    const points = sketch.pieces.flatMap(({ paths }) =>
      paths.flatMap(({ start, commands }) => [start, ...commands.map(({ to }) => to)]),
    )
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(frame.w)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(frame.h)
    }
    for (const { fill, stroke } of sketch.pieces)
      for (const paint of [fill, stroke]) if (paint !== undefined) expect(paint.color).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it("keeps the labels of neighbouring parts apart, so a named figure turns to any angle", () => {
    const pins = [
      { on: "Moving jaw", label: "Clamps the work" },
      { on: "Lead screw", label: "One turn moves the jaw 2 mm" },
      { on: "Bench plate", label: "Bolted to the bench" },
    ]
    for (const camera of [
      { azimuth: 170, elevation: 30 },
      { azimuth: -180, elevation: 10 },
      { azimuth: 0, elevation: 80 },
    ]) {
      const laid = laidBlock("figure", { ...viseScene, pins, camera })
      expect(laid.problems).toEqual([])
      const boxes = pins.flatMap(({ on }) => laid.boxes.get(`Label: ${on}`) ?? [])
      for (const [at, one] of boxes.entries())
        for (const two of boxes.slice(at + 1))
          expect(
            one.x + one.w <= two.x || two.x + two.w <= one.x || one.y + one.h <= two.y || two.y + two.h <= one.y,
          ).toBe(true)
    }
  })

  it(
    "lays every third degree of a turn that brings two named parts together, their labels never covering each other",
    { timeout: 60_000 },
    () => {
      const pins = [
        { on: "Moving jaw", label: "Clamps the work" },
        { on: "Lead screw", label: "One turn moves the jaw 2 mm" },
      ]
      for (let step = 0; step <= 60; step += 3) {
        const camera = { azimuth: 110 + step, elevation: 10 + step / 3 }
        const laid = laidBlock("figure", { ...viseScene, pins, camera })
        const [one, two] = pins.map(({ on }) => laid.boxes.get(`Label: ${on}`))
        if (one === undefined || two === undefined) continue
        expect(
          one.x + one.w <= two.x || two.x + two.w <= one.x || one.y + one.h <= two.y || two.y + two.h <= one.y,
        ).toBe(true)
      }
    },
  )

  it("never refuses seven named parts at any angle or step apart", { timeout: 120_000 }, () => {
    const pins = ["Bench plate", "Fixed jaw", "Moving jaw", "Lead screw", "Handle hub", "Guide rail 1", "Body"].map(
      (on, at) => ({ on, label: at % 2 === 0 ? on : `${on} holds the work` }),
    )
    const refused: string[] = []
    const draw = (props: Record<string, unknown>) => {
      const answer = refusal({ pins, ...props })
      if (answer !== "accepted") refused.push(`${JSON.stringify(props)}: ${answer}`)
    }
    for (let azimuth = -180; azimuth < 180; azimuth += 15)
      for (const elevation of [10, 45, 80]) draw({ camera: { azimuth, elevation } })
    for (let step = 0; step <= 20; step++) draw({ pose: { apart: step / 20 } })
    expect(refused).toEqual([])
  })

  it("takes the sample apart at every step between assembled and apart", () => {
    for (const apart of [0.05, 0.2, 0.35]) expect(refusal({ pose: { apart } })).toBe("accepted")
  })
})
