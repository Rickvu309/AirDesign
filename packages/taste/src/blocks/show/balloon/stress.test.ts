import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style } from "../../../index.js"

function lettering(props: object) {
  const { theme } = style("neutral")!
  const tree = block("balloon", props, { theme, size: formats[0]!.size, room: { w: 440, h: 300 } })
  const texts: doom.Text[] = []
  const walk = (node: doom.TreeNode) => {
    const text = (node.props as { text?: doom.Text }).text
    if (node.type === "shape" && text !== undefined) texts.push(text)
    for (const child of node.children ?? []) walk(child)
  }
  walk(tree)
  return texts
}

describe("stressed words in a balloon", () => {
  it("sets a word wrapped in ** in bold italic and letters it without the stars", () => {
    const [plain] = lettering({ text: "Anh đến muộn rồi.", tail: [300, 260] })
    const [first, second] = lettering({ text: "Anh đến **muộn** rồi.", then: "**Lại** nữa", tail: [-30, 20] })
    expect(first!.chars).toBe(plain!.chars)
    const runs = first!.spans.map((span, at, all) => ({
      words: first!.chars.slice(at === 0 ? 0 : all[at - 1]!.end, span.end).trim(),
      italic: span.italic === true,
    }))
    expect(runs.filter(({ italic }) => italic)).toEqual([{ words: "muộn", italic: true }])
    expect(first!.spans.every((span) => span.bold === true && span.font === "Barlow Condensed")).toBe(true)
    expect(second!.chars).toBe("Lại nữa")
    expect(second!.spans[0]).toMatchObject({ end: 3, italic: true })
  })

  it("keeps stars that close nothing as written", () => {
    const [text] = lettering({ text: "Năm **sao", tail: [300, 260] })
    expect(text!.chars.replaceAll("\n", " ")).toBe("Năm **sao")
    expect(text!.spans.some((span) => span.italic === true)).toBe(false)
  })
})
