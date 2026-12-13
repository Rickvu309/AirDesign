import { describe, expect, it } from "vitest"
import type * as doom from "@airdesign/doom"
import { block, formats, styles } from "../../../index.js"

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
})
