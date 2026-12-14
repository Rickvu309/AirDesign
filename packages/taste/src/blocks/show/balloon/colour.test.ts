import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style } from "../../../index.js"
import { scripts as named, trueInk as namedInk } from "../../../families/manga/index.js"
import variables from "../../../../files/variables/core.json" with { type: "json" }

const value = (alias: string) =>
  String((variables as Record<string, unknown>)[alias.slice(1, -1)] ?? alias).toLowerCase()
const scripts = Object.fromEntries(
  Object.entries(named).map(([name, colours]) => [
    name,
    Object.fromEntries(Object.entries(colours).map(([field, alias]) => [field, value(alias)])),
  ]),
) as Record<keyof typeof named, Record<keyof (typeof named)["fire"], string>>
const trueInk = { black: value(namedInk.black), white: value(namedInk.white) }

type Shape = { readonly name: string; readonly props: Record<string, any> }

function drawn(props: object, room = { w: 420, h: 220 }) {
  const { theme } = style("neutral")!
  const shapes: Shape[] = []
  const walk = (node: doom.TreeNode) => {
    if (node.type === "shape") shapes.push({ name: node.name ?? "", props: node.props as Record<string, any> })
    for (const child of node.children ?? []) walk(child)
  }
  walk(block("balloon", props, { theme, size: formats[0]!.size, room }))
  return shapes
}

const body = (shapes: readonly Shape[]) => shapes.find(({ name }) => name === "Balloon")!
const spans = (shape: Shape) => shape.props.text.spans as readonly Record<string, unknown>[]

describe("balloon in colour", () => {
  it("letters a dark voice in white on a black oval", () => {
    const dark = body(drawn({ text: "Ngươi không thoát được đâu.", style: "dark", tail: [80, 260] }))
    expect(dark.props.fills).toEqual([{ kind: "solid", color: { var: "text" } }])
    expect(dark.props.strokes).toEqual([{ kind: "solid", color: { var: "background" } }])
    expect(spans(dark).every(({ color }) => (color as { var: string }).var === "background")).toBe(true)
  })

  it("letters a dark voice in true black and white under a light", () => {
    const dark = body(drawn({ text: "Ngươi không thoát được đâu.", style: "dark", light: "shadow" }))
    expect(dark.props.fills).toEqual([{ kind: "solid", color: trueInk.black }])
    expect(spans(dark).every(({ color }) => color === trueInk.white)).toBe(true)
  })

  it("keeps speech white with true black words and outline under a light", () => {
    const speech = body(drawn({ text: "Anh đến muộn rồi.", light: "fire" }))
    expect(speech.props.fills).toEqual([{ kind: "solid", color: trueInk.white }])
    expect(speech.props.strokes).toEqual([{ kind: "solid", color: trueInk.black }])
    expect(spans(speech).every(({ color }) => color === trueInk.black)).toBe(true)
  })

  it("letters every balloon in capitals under a light and fits the words in capitals", () => {
    const lit = drawn({ text: "Anh đến muộn rồi, Minh à.", light: "rain" }, { w: 200, h: 140 })
    expect(spans(body(lit)).every(({ case: letters }) => letters === "upper")).toBe(true)
    const plain = drawn({ text: "Anh đến muộn rồi, Minh à." }, { w: 200, h: 140 })
    expect(spans(body(plain)).some(({ case: letters }) => letters === "upper")).toBe(false)
    const width = (shapes: readonly Shape[]) => body(shapes).props.plot.x[1] - body(shapes).props.plot.x[0]
    expect(width(lit)).toBeGreaterThanOrEqual(width(plain))
  })

  it("sets a caption in italic capitals on a see-through box", () => {
    const caption = body(drawn({ text: "Hầm ngục cấp S đã mở.", style: "caption" }))
    expect(caption.props.fills).toEqual([{ kind: "solid", color: { var: "background" }, opacity: 0.65 }])
    expect(spans(caption).every(({ italic, case: letters }) => italic === true && letters === "upper")).toBe(true)
  })

  it("tints a caption with the light's rim colour", () => {
    const caption = body(drawn({ text: "Hầm ngục cấp S đã mở.", style: "caption", light: "fire" }))
    expect(caption.props.fills).toEqual([{ kind: "solid", color: scripts.fire.rim, opacity: 0.65 }])
  })

  it("leaves today's ink balloon unchanged without a light", () => {
    const speech = body(drawn({ text: "Anh đến muộn rồi." }))
    expect(speech.props.fills).toEqual([{ kind: "solid", color: { var: "background" } }])
    expect(spans(speech).every(({ color }) => (color as { var: string }).var === "text")).toBe(true)
  })
})
