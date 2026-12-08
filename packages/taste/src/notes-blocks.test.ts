import { describe, expect, it } from "vitest"

import { block } from "./catalog/index.js"
import { layersOf } from "./testing/layers.js"
import { looks } from "./testing/drawn-part.js"

const [look] = looks
const deck = { theme: look!.theme, size: look!.format.size }

describe("code-block", () => {
  it("preserves indentation and attaches a numbered note to a focused line", () => {
    const layers = layersOf("code-block", look!.theme, look!.format)
    expect(layers.find(({ name }) => name === "Code line 3 text")?.chars).toMatch(/^    \S/u)
    const focus = layers.find(({ name }) => name === "Code line 8")!
    const note = layers.find(({ name }) => name === "Line 8 note number")!
    expect(note.chars).toBe("[8]")
    expect(note.box.x).toBeGreaterThanOrEqual(focus.box.x + focus.box.w)
    expect(note.box.y).toBeGreaterThanOrEqual(focus.box.y)
    expect(note.box.y + note.box.h).toBeLessThanOrEqual(focus.box.y + focus.box.h)
  })

  it("refuses more than twelve lines and lines beyond eighty characters", () => {
    const insert = (code: string) => block("code-block", { code, notes: [] }, deck)
    expect(() => insert(Array(13).fill("step();").join("\n"))).toThrow(/appendix/u)
    expect(() => insert("x".repeat(81))).toThrow(/80 characters/u)
  })
})

describe("disclaimer", () => {
  it("keeps distinct notices separate with full-size caution text", () => {
    const layers = layersOf("disclaimer", look!.theme, look!.format)
    const bodies = layers.filter(({ name }) => name.startsWith("Notice text: "))
    expect(bodies).toHaveLength(2)
    expect(bodies.every(({ fontSize }) => fontSize === look!.theme.textStyles.body2.size)).toBe(true)
  })

  it("refuses more than two notices", () => {
    expect(() =>
      block("disclaimer", { notices: Array(3).fill({ heading: "Notice", text: "An important qualification." }) }, deck),
    ).toThrow(/disclaimer block on a dedicated slide/u)
  })
})

describe("references", () => {
  it("retains consecutive numbers from a continuation's starting number", () => {
    const tree = block("references", { startAt: 12, entries: ["First citation.", "Second citation."] }, deck)
    const numbers = tree.children?.[0]?.children?.[1]?.children?.map((row) => row.children?.[0]?.props)
    expect(numbers).toMatchObject([{ text: { chars: "12." } }, { text: { chars: "13." } }])
  })

  it("refuses more than twelve references", () => {
    expect(() => block("references", { entries: Array(13).fill("A brief citation.") }, deck)).toThrow(
      /references block on the next slide/u,
    )
  })
})
