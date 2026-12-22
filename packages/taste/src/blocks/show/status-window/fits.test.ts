import { describe, expect, it } from "vitest"
import type * as doom from "@airdesign/doom"
import { block, formats, styles } from "../../../index.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const deck = { theme: styles.find(({ id }) => id === "neutral")!.theme, size: formats[0]!.size }
type Shape = { readonly name: string; readonly props: Record<string, any> }
const shapes = (node: doom.TreeNode): readonly Shape[] =>
  node.type === "shape"
    ? [node as unknown as Shape]
    : ("children" in node ? (node.children ?? []) : []).flatMap((child) => shapes(child as doom.TreeNode))
const draw = (props: object, w: number) => {
  const frame = block("status-window", props, { ...deck, room: { w, h: 92 } })
  const box = (frame.props as { readonly box: { readonly w: number; readonly h: number } }).box
  return { box, layers: shapes(frame) }
}
const named = (layers: readonly Shape[], name: string) => layers.find((layer) => layer.name === name)
const header = (layers: readonly Shape[]) =>
  String((named(layers, "Header") ?? named(layers, "Frame"))!.props.text.chars).split("\n")

const quest = { style: "notice", title: "NHIỆM VỤ KHẨN CẤP", text: "Rời khỏi khu rừng **trước bình minh**." }
const level = { text: "Bạn đã lên cấp.\nCấp độ: 12 → **13**", title: "THÔNG BÁO!" }
const collected = [
  { ...quest, w: 278 },
  { ...quest, w: 320 },
  { ...quest, w: 371 },
]
const sent = [
  quest,
  { ...level, style: "notice" },
  { ...level, style: "title" },
  { style: "notice", title: "Thông báo", text: "Nhiệm vụ mới: **Sống sót**\nqua cổng hạng D." },
  { style: "title", title: "Danh hiệu: Kẻ Săn Sói", text: "Mọi chỉ số tăng 40% khi đánh thú." },
]

describe("a status window fits what agents send", () => {
  it.for(collected)("lands the $style window titled $title at $w px", ({ w, ...props }) => {
    const { box, layers } = draw(props, w)
    expect(box.w).toBe(w)
    expect(header(layers).join(" ")).toContain(props.style === "notice" ? props.title : `[${props.title}]`)
  })

  it.for(sent)("lands the $style window titled $title at every width from its least up", (props) => {
    const refused = Array.from({ length: 70 }, (_, at) => 240 + 4 * at).flatMap((w) => {
      try {
        draw(props, w)
        return []
      } catch (error) {
        return [`${String(w)}: ${(error as Error).message}`]
      }
    })
    expect(refused).toEqual([])
  })

  it("drops the window controls before it shrinks the header", () => {
    const { layers } = draw(quest, 300)
    expect(named(layers, "Close")).toBeUndefined()
    expect(named(layers, "Header")!.props.text.spans[0].size).toBeGreaterThan(
      named(layers, "Frame")!.props.text.spans[0].size,
    )
  })

  it("shrinks a title too wide for the header to the body size, then wraps it and grows taller", () => {
    const long = { style: "title", title: "Danh hiệu: Kẻ Săn Sói", text: "Mọi chỉ số tăng 40% khi đánh thú." }
    const shrunk = draw(long, 250)
    const spans = named(shrunk.layers, "Frame")!.props.text.spans
    expect(spans[0].size).toBe(spans.at(-1).size)
    const wrapped = draw({ ...long, title: "Danh hiệu mới: Kẻ Săn Sói Bóng Đêm" }, 240)
    expect(header(wrapped.layers).slice(0, 2).join(" ")).toBe("[Danh hiệu mới: Kẻ Săn Sói Bóng Đêm]")
    expect(wrapped.box.h).toBeGreaterThan(shrunk.box.h)
  })

  it("takes as many lines as its words need at a narrow width, and notes a text past 160 characters", () => {
    const text =
      "Kẻ gác cổng đã dùng **Cuồng Nộ**. Mọi chỉ số tăng gấp **2 lần** trong **3 phút**. Hãy rời khỏi cổng ngay."
    const { box, layers } = draw({ text }, 240)
    expect(box.w).toBe(240)
    expect(String(named(layers, "Frame")!.props.text.chars).split("\n").length).toBeGreaterThan(4)
    expect(noted("status-window", { text: `${text} ${text}` })).toEqual(
      drawnWith(["text", "block-words", "characters, and a window"]),
    )
  })

  it.for(["Zqxmarker", "Thông báo", "nhiệm vụ khẩn cấp"])(
    "keeps the notice title %s as given and sets it in capitals",
    (title) => {
      const { layers } = draw({ title, text: "Đã mở khoá." }, 360)
      const lettered = named(layers, "Header")!.props.text
      expect(lettered.chars).toBe(title)
      expect(lettered.spans[0].case).toBe("upper")
    },
  )
})
