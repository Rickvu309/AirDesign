import { describe, expect, it } from "vitest"
import type * as doom from "@airdesign/doom"
import { block, formats, styles } from "../../../index.js"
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

const deck = { theme: styles.find(({ id }) => id === "neutral")!.theme, size: formats[0]!.size }
type Shape = { readonly name: string; readonly props: Record<string, any> }
const shapes = (node: doom.TreeNode): readonly Shape[] =>
  node.type === "shape"
    ? [node as unknown as Shape]
    : ("children" in node ? (node.children ?? []) : []).flatMap((child) => shapes(child as doom.TreeNode))
const build = (props: object, w: number, h: number) => ({
  frame: block("sound-effect", props, { ...deck, room: { w, h } }),
})

describe("sound-effect", () => {
  it("draws each letter as one path behind its rim and edge, spanning the box's width at the letters' own shape", () => {
    const { frame } = build({ text: "RẦM!" }, 600, 400)
    const height = (frame.props as { readonly box: { readonly h: number } }).box.h
    const layers = shapes(frame)
    expect(layers.map(({ name }) => name)).toEqual(
      ["R", "Ầ", "M", "!"].flatMap((letter) => [`${letter} edge`, `${letter} rim`, letter]),
    )
    expect(layers.every(({ props }) => props.geometry.d.length <= 4000)).toBe(true)
    const reach = ({ props }: Shape, side: "x" | "y") => {
      const [low, high] = props.plot[side] as readonly [number, number]
      return [low - props.stroke.weight / 2, high + props.stroke.weight / 2]
    }
    const xs = layers.flatMap((layer) => reach(layer, "x"))
    const ys = layers.flatMap((layer) => reach(layer, "y"))
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-1)
    expect(Math.max(...xs)).toBeLessThanOrEqual(601)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-1)
    expect(Math.max(...ys)).toBeLessThanOrEqual(height + 1)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(590)
  })

  it("paints letters in theme roles, never raw colours", () => {
    const { frame } = build({ text: "ドン", fill: "paper" }, 400, 200)
    const vars = new Set(
      shapes(frame).flatMap(({ props }) => [...props.fills, ...props.strokes].map(({ color }) => color.var)),
    )
    expect(vars).toEqual(new Set(["text", "background"]))
  })

  it("refuses a letter no face draws on the text field", () => {
    expect(() => build({ text: "汉字" }, 400, 200)).toThrow(/no face draws 汉 字/)
  })

  it("fills the letters with the light's colours over a white rim and a black edge", () => {
    const layers = shapes(build({ text: "VỤT", light: "rain", fill: "scene" }, 400, 200).frame)
    const letter = layers.find(({ name }) => name === "V")!
    const [base, shading] = letter.props.fills
    expect(base).toEqual({ kind: "solid", color: scripts.rain.base })
    expect(shading.kind).toBe("gradient")
    expect(shading.stops.map(({ color }: { color: { var: string } }) => color.var)).toEqual(["background", "text"])
    expect(shading.opacity).toBeGreaterThan(0)
    expect(shading.opacity).toBeLessThan(1)
    expect(letter.props.strokes).toEqual([])
    expect(layers.find(({ name }) => name === "V rim")!.props.strokes).toEqual([
      { kind: "solid", color: trueInk.white },
    ])
    expect(layers.find(({ name }) => name === "V edge")!.props.strokes).toEqual([
      { kind: "solid", color: trueInk.black },
    ])
  })

  it("letters ink in true black on a colour page and in the theme's ink without a light", () => {
    const lit = shapes(build({ text: "ẦM", light: "fire" }, 400, 200).frame).find(({ name }) => name === "Ầ")!
    expect(lit.props.fills).toEqual([{ kind: "solid", color: trueInk.black }])
    const plain = shapes(build({ text: "ẦM" }, 400, 200).frame).find(({ name }) => name === "Ầ")!
    expect(plain.props.fills).toEqual([{ kind: "solid", color: { var: "text" } }])
  })

  it("refuses fill scene without a light on the fill field", () => {
    expect(() => build({ text: "VỤT", fill: "scene" }, 400, 200)).toThrow(/fill scene .*light/)
  })

  it("letters a small sound in white with an ink outline behind and no rim", () => {
    const layers = shapes(build({ text: "RUNG", style: "small", face: "Sedgwick Ave Display" }, 300, 100).frame)
    expect(layers.map(({ name }) => name)).toEqual(["R", "U", "N", "G"].flatMap((letter) => [`${letter} edge`, letter]))
    const letter = layers.find(({ name }) => name === "R")!
    expect(letter.props.fills).toEqual([{ kind: "solid", color: { var: "background" } }])
    expect(letter.props.strokes).toEqual([])
    const edge = layers.find(({ name }) => name === "R edge")!
    expect(edge.props.strokes).toEqual([{ kind: "solid", color: { var: "text" } }])
    expect(edge.props.stroke.weight).toBeGreaterThan(0)
  })
})
