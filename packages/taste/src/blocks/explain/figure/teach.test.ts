import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, sketchAt } from "../../../catalog/index.js"
import { BlockPropertyError } from "../../../tree/index.js"
import { deck, laidBlock } from "../../../testing/laid-block.js"
import { viseScene } from "./sample.js"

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

  it("numbers each pin on its part and lists number and label in a key beside the figure", () => {
    const pins = [
      { on: "Moving jaw", label: "Clamps the work" },
      { on: "Lead screw", label: "One turn moves the jaw 2 mm" },
    ]
    const laid = laidBlock("figure", { ...viseScene, pins })
    expect(laid.problems).toEqual([])
    for (const name of ["Pin 1", "Pin 2", "Key 1 number", "Key 1 label", "Key 2 label"])
      expect(laid.names).toContain(name)
    const figure = laid.boxes.get("Figure")!
    const key = laid.boxes.get("Key")!
    expect(key.x).toBeGreaterThanOrEqual(figure.x + figure.w)
    for (const pin of ["Pin 1", "Pin 2"]) {
      const box = laid.boxes.get(pin)!
      expect(box.x).toBeGreaterThanOrEqual(figure.x)
      expect(box.x + box.w).toBeLessThanOrEqual(figure.x + figure.w)
    }
  })

  it("keeps the drawing's frame and the key in place while the figure turns", () => {
    const pins = [{ on: "Moving jaw", label: "Clamps the work" }]
    const frames = [25, 105].map((azimuth) => {
      const laid = laidBlock("figure", { ...viseScene, pins, camera: { azimuth, elevation: 50 } })
      return [laid.boxes.get("Figure"), laid.boxes.get("Key")]
    })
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

  it("keeps pins on neighbouring parts apart, so a pinned figure turns to any angle", () => {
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
      const [one, two] = [laid.boxes.get("Pin 1")!, laid.boxes.get("Pin 2")!]
      expect(one.x + one.w <= two.x || two.x + two.w <= one.x || one.y + one.h <= two.y || two.y + two.h <= one.y).toBe(
        true,
      )
    }
  })

  it("draws every step of a turn that brings two pins together, the pins never covering each other", () => {
    const pins = [
      { on: "Moving jaw", label: "Clamps the work" },
      { on: "Lead screw", label: "One turn moves the jaw 2 mm" },
    ]
    for (let step = 0; step <= 60; step += 1) {
      const camera = { azimuth: 110 + step, elevation: 10 + step / 3 }
      const origin = { block: "figure", props: { ...viseScene, pins, camera } }
      const [one, two] = sketchAt(origin as doom.Props["origin"], deck, { w: 1240, h: 560 })!.pins
      expect(Math.max(Math.abs(one![0] - two![0]), Math.abs(one![1] - two![1]))).toBeGreaterThanOrEqual(40)
    }
  })

  it("takes the sample apart at every step between assembled and apart", () => {
    for (const apart of [0.05, 0.2, 0.35]) expect(refusal({ pose: { apart } })).toBe("accepted")
  })
})
