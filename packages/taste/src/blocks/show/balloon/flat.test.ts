import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style } from "../../../index.js"

type Shape = {
  readonly name: string
  readonly d: string
  readonly plot: { x: number[]; y: number[] }
  readonly text?: doom.Text
}

function drawn(props: object, box: { w: number; h: number }) {
  const { theme } = style("neutral")!
  const tree = block("balloon", props, { theme, size: formats[0]!.size, room: box })
  const shapes: Shape[] = []
  const walk = (node: doom.TreeNode) => {
    const own = node.props as Record<string, unknown>
    if (node.type === "shape")
      shapes.push({
        name: node.name ?? "",
        d: (own.geometry as { d: string }).d,
        plot: own.plot as Shape["plot"],
        ...(own.text === undefined ? {} : { text: own.text as doom.Text }),
      })
    for (const child of node.children ?? []) walk(child)
  }
  walk(tree)
  return shapes
}

describe("a flat balloon lettered as an oval", () => {
  const flat = { w: 351, h: 72 }
  const line = "Finally, lunch!"
  const outlineOf = (kind: string, box: { w: number; h: number }) => ({
    shapes: drawn({ text: line, style: kind, tail: [] }, box),
  })
  const named = (shapes: readonly Shape[], name: string) => shapes.find((shape) => shape.name === name)!
  const turnsOf = (d: string) => {
    const curves = [...d.matchAll(/C([^CZ]{1,120})/g)].map(([, body]) =>
      body!
        .trim()
        .split(/[\s,]+/)
        .map(Number)
        .reduce<number[][]>(
          (all, value, index) => (index % 2 === 0 ? [...all, [value]] : (all.at(-1)!.push(value), all)),
          [],
        ),
    )
    return curves.map((curve, index) => {
      const next = curves[(index + 1) % curves.length]!
      const [c2, end, c1] = [curve[1]!, curve[2]!, next[0]!]
      const into = Math.atan2(end[1]! - c2[1]!, end[0]! - c2[0]!)
      const out = Math.atan2(c1[1]! - end[1]!, c1[0]! - end[0]!)
      return Math.abs(Math.atan2(Math.sin(out - into), Math.cos(out - into)))
    })
  }

  it.each([["speech"], ["whisper"]])("draws a flat %s balloon as one smooth oval with no straight side", (kind) => {
    const { shapes } = outlineOf(kind, flat)
    const { d } = named(shapes, "Balloon")
    expect(d).not.toMatch(/[LA]/)
    const turns = turnsOf(d)
    expect(turns.length).toBeGreaterThanOrEqual(4)
    expect(Math.max(...turns)).toBeLessThan(0.05)
  })

  it("inks a flat speech balloon with a heavier line along its underside, below the words", () => {
    const { shapes } = outlineOf("speech", flat)
    const ink = named(shapes, "Balloon ink")
    const body = named(shapes, "Balloon")
    expect(shapes.indexOf(ink)).toBeLessThan(shapes.indexOf(body))
    const middle = (body.plot.y[0]! + body.plot.y[1]!) / 2
    expect(ink.plot.y[1]).toBeLessThan(middle)
    expect(body.plot.y[0]! - ink.plot.y[0]!).toBeGreaterThan(0.5)
    expect(ink.plot.x[1]! - ink.plot.x[0]!).toBeGreaterThan((body.plot.x[1]! - body.plot.x[0]!) / 2)
  })

  it.each(["thought", "shout", "whisper", "radio"])("keeps a flat %s balloon's own even line", (kind) => {
    const { shapes } = outlineOf(kind, flat)
    expect(shapes.map(({ name }) => name)).not.toContain("Balloon ink")
  })

  it.each([
    ["thought", "Lắp xong rồi, sao vẫn kẹt thế này?", 222, 111],
    ["speech", "Xích tuột rồi! Đưa tớ cái cờ lê.", 300, 48],
  ])("never asks a flat %s balloon for a wider box than a straight-sided band needed", (kind, text, w, h) => {
    const shapes = drawn({ text, style: kind, tail: [w * 0.9, h * 1.5] }, { w, h })
    expect(named(shapes, "Balloon").text!.chars.replace(/\n/g, " ")).toBe(text)
  })

  it("keeps the ink weight off an oval speech balloon", () => {
    const { shapes } = outlineOf("speech", { w: 300, h: 180 })
    expect(shapes.map(({ name }) => name)).not.toContain("Balloon ink")
  })
})
