import { describe, expect, it } from "vitest"
import type * as doom from "@airdesign/doom"
import { block, formats, styles } from "../../../index.js"

const deck = { theme: styles.find(({ id }) => id === "neutral")!.theme, size: formats[0]!.size }
type Shape = { readonly name: string; readonly props: Record<string, any> }
const shapes = (node: doom.TreeNode): readonly Shape[] =>
  node.type === "shape"
    ? [node as unknown as Shape]
    : ("children" in node ? (node.children ?? []) : []).flatMap((child) => shapes(child as doom.TreeNode))
const draw = (props: object, w = 330, h = 60) => {
  const frame = block("status-window", props, { ...deck, room: { w, h } })
  const box = (frame.props as { readonly box: { readonly w: number; readonly h: number } }).box
  return { box, layers: shapes(frame) }
}
const named = (layers: readonly Shape[], name: string) => layers.find((layer) => layer.name === name)
const chars = (layer: Shape | undefined) => (layer?.props.text?.chars ?? "") as string

describe("status-window", () => {
  it("draws a notice with its frame, window controls, a round mark and a centred header over centred lines", () => {
    const { box, layers } = draw({ text: "Bạn đã nhận được **Chìa khoá cổng**." })
    expect(box.w).toBe(330)
    expect(layers.map(({ name }) => name)).toEqual(
      expect.arrayContaining(["Frame", "Top rail", "Minimise", "Close", "Mark", "Mark sign", "Rule", "Header"]),
    )
    expect(chars(named(layers, "Header"))).toBe("THÔNG BÁO")
    expect(chars(named(layers, "Frame")).replaceAll("\n", " ")).toContain("Chìa khoá cổng")
    expect(named(layers, "Frame")!.props.text.paras.every(({ align }: { align: string }) => align === "center")).toBe(
      true,
    )
  })

  it("paints a stressed term in the accent and the rest in the plain words colour", () => {
    const { layers } = draw({ text: "Đã dùng **Bước Tàng Hình**." })
    const spans = named(layers, "Frame")!.props.text.spans as readonly { color: string; end: number }[]
    const text = chars(named(layers, "Frame"))
    const accent = spans.filter(({ color }) => color !== spans[0]!.color)
    expect(accent).toHaveLength(1)
    const start = spans[spans.indexOf(accent[0]!) - 1]!.end
    expect(text.slice(start, accent[0]!.end)).toBe("Bước Tàng Hình")
  })

  it("grows the box to fit its lines and keeps every line inside the frame", () => {
    const short = draw({ text: "Cấp độ tăng." })
    const long = draw({ text: "Kẻ gác cổng đã dùng **Cuồng Nộ**.\nMọi chỉ số tăng gấp **2 lần** trong **3 phút**." })
    expect(long.box.h).toBeGreaterThan(short.box.h)
    const frame = named(long.layers, "Frame")!
    expect(frame.props.text.padding.b).toBeGreaterThan(0)
    expect(frame.props.text.chars.split("\n").length).toBeGreaterThanOrEqual(2)
  })

  it("draws a title window with a glowing edge and a bracketed title over left-aligned lines, without controls", () => {
    const { layers } = draw({
      style: "title",
      title: "Danh hiệu: Kẻ Săn Sói",
      text: "Mọi chỉ số tăng 40% khi đánh thú.",
    })
    expect(chars(named(layers, "Frame")).split("\n")[0]).toBe("[Danh hiệu: Kẻ Săn Sói]")
    expect(named(layers, "Frame")!.props.text.paras.every(({ align }: { align: string }) => align === "left")).toBe(
      true,
    )
    expect(named(layers, "Minimise")).toBeUndefined()
    expect(named(layers, "Mark")).toBeUndefined()
    expect(named(layers, "Frame")!.props.effects.some(({ kind }: { kind: string }) => kind === "dropShadow")).toBe(true)
  })

  it("balances a wrapped line so the last line is not a lone word", () => {
    const lines = chars(named(draw({ text: "Bạn đã nhận được **Chìa khoá cổng**." }).layers, "Frame")).split("\n")
    expect(lines).toHaveLength(2)
    expect(lines.at(-1)).toContain(" ")
  })

  it("breaks after a sentence when that takes no more lines", () => {
    const { layers } = draw(
      { style: "title", title: "Danh hiệu", text: "Chịu lửa tốt hơn **30%**. Mọi đòn lửa gây thêm sát thương." },
      360,
    )
    expect(chars(named(layers, "Frame")).split("\n").slice(1)).toEqual([
      "Chịu lửa tốt hơn 30%.",
      "Mọi đòn lửa gây thêm sát thương.",
    ])
  })

  it("takes the height its lines need when no height is given", () => {
    const one = draw({ text: "Cấp độ tăng." }, 330, 40).box.h
    const two = draw({ text: "Cấp độ tăng.\nHai dòng." }, 330, 40).box.h
    expect(one).toBeGreaterThan(40)
    expect(Math.abs(two - one - 24 * 1.24)).toBeLessThanOrEqual(1)
  })

  it("lands in a box taller than its lines without stretching the window", () => {
    const tall = draw({ text: "Cấp độ tăng." }, 330, 400)
    const fitted = draw({ text: "Cấp độ tăng." }, 330, 40)
    const frame = ({ layers }: { layers: readonly Shape[] }) => named(layers, "Frame")!.props
    expect(frame(tall).text.padding).toEqual(frame(fitted).text.padding)
    expect(frame(tall).plot).toEqual(frame(fitted).plot)
  })

  it("refuses empty words and more lines than a window holds", () => {
    expect(() => draw({ text: "  " })).toThrow(/text is empty/)
    expect(() => draw({ text: "Một.\nHai.\nBa.\nBốn.\nNăm." })).toThrow(/holds up to 4 lines/)
  })
})
