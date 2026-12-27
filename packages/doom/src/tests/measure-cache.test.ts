import { describe, expect, it, vi } from "vitest"
import { type MeasureLayout, type Text, measureWithLayout } from "../index.js"
import { testTheme } from "../testing/theme.js"

const face = { family: "airdesign-face-geist", weight: 400, style: "normal", variations: "" } as const
const metrics = { ascent: 1.005, descent: 0.295 }

function fakeLayout(pendingRef: { value: boolean } = { value: false }): MeasureLayout {
  return ({ text, width, runs }) => {
    const charWidth = runs[0]?.bold ? 9 : 8
    const maxChars = Number.isFinite(width) ? Math.max(1, Math.floor(width / charWidth)) : text.length
    const lines = []
    for (let start = 0; start < text.length; start += maxChars) {
      const end = Math.min(text.length, start + maxChars)
      const slice = text.slice(start, end)
      lines.push({
        start,
        end,
        advance: slice.length * charWidth,
        faces: [{ start, end, face, metrics }],
        glyphs: Array.from(slice, (_, idx) => ({
          id: 100 + idx,
          cluster: start + idx,
          x: idx * charWidth,
          advance: charWidth,
          dx: 0,
          dy: 0,
        })),
      })
    }
    return { direction: "ltr", ...(pendingRef.value ? { pending: true as const } : {}), lines }
  }
}

function makeBullets(items: readonly { readonly lead: string; readonly body: string }[]): Text {
  let chars = ""
  const spans = []
  const paras = []
  for (let i = 0; i < items.length; i += 1) {
    if (i > 0) chars += "\n"
    const item = items[i]!
    const leadStart = chars.length
    chars += item.lead
    spans.push({ start: leadStart, end: chars.length, bold: true })
    const bodyStart = chars.length
    chars += item.body
    spans.push({ start: bodyStart, end: chars.length })
    paras.push({ list: "bullet" as const, level: 0, spaceAfter: 6 })
  }
  return {
    chars,
    spans,
    paras,
    style: "body",
    alignV: "top",
    wrap: "words",
    resize: "height",
    language: "en-US",
  }
}

describe("measureWithLayout per-paragraph cache", () => {
  it("skips re-flowing unchanged paragraphs and bullet labels when typing in the last bullet", () => {
    const spy = vi.fn(fakeLayout())
    const measure = measureWithLayout(spy)
    const base = [
      { lead: "Revenue: ", body: "Q4 EMEA bookings reached €14.2M—up 28% YoY." },
      { lead: "APAC: ", body: "Chiến lược tăng trưởng thị trường Việt Nam." },
      { lead: "Japan: ", body: "戦略的市場拡大と収益最適化により導入率向上。" },
      { lead: "Margin: ", body: "Gross margin expanded 420 bps to 79.4%." },
      { lead: "Roadmap: ", body: "Sub-16ms rich-text typing latency" },
    ]

    measure(makeBullets(base), testTheme, 320)
    expect(spy).toHaveBeenCalledTimes(6)
    spy.mockClear()

    const edited = makeBullets([...base.slice(0, 4), { lead: "Roadmap: ", body: "Sub-16ms rich-text typing latency!" }])
    const cachedResult = measure(edited, testTheme, 320)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0]![0].text).toBe("Roadmap: Sub-16ms rich-text typing latency!")

    const freshResult = measureWithLayout(fakeLayout())(edited, testTheme, 320)
    expect(cachedResult).toEqual(freshResult)
  })

  it("produces bit-for-bit identical shifted source offsets when editing paragraph 1", () => {
    const spy = vi.fn(fakeLayout())
    const measure = measureWithLayout(spy)
    const base = [
      { lead: "First: ", body: "Initial text" },
      { lead: "Second: ", body: "Unchanged Vietnamese — Tiếng Việt" },
      { lead: "Third: ", body: "Unchanged CJK — 日本語テスト" },
    ]

    measure(makeBullets(base), testTheme, 300)
    spy.mockClear()

    const edited = makeBullets([{ lead: "First: ", body: "Initial text expanded" }, ...base.slice(1)])
    const cachedResult = measure(edited, testTheme, 300)
    expect(spy).toHaveBeenCalledTimes(1)

    const freshResult = measureWithLayout(fakeLayout())(edited, testTheme, 300)
    expect(cachedResult).toEqual(freshResult)
  })

  it("never caches pending or undefined paragraph layouts", () => {
    const pendingRef = { value: true }
    const spy = vi.fn(fakeLayout(pendingRef))
    const measure = measureWithLayout(spy)
    const text = makeBullets([{ lead: "Note: ", body: "Loading fonts" }])

    const pending = measure(text, testTheme, 300)
    expect(pending.lines.some((line) => line.pending)).toBe(true)

    pendingRef.value = false
    const settled = measure(text, testTheme, 300)
    expect(settled.lines.some((line) => line.pending)).toBe(false)
    expect(settled.lines[0]?.runs[0]?.glyphs).toBeDefined()
  })

  it("evicts oldest entries cleanly when exceeding paragraph cache capacity", () => {
    const spy = vi.fn(fakeLayout())
    const measure = measureWithLayout(spy)
    const firstText = makeBullets([{ lead: "Item 0: ", body: "Value 0" }])
    const first = measure(firstText, testTheme, 300)
    for (let i = 1; i <= 550; i += 1) {
      measure(makeBullets([{ lead: `Item ${String(i)}: `, body: `Value ${String(i)}` }]), testTheme, 300)
    }
    const recomputed = measure(makeBullets([{ lead: "Item 0: ", body: "Value 0" }]), testTheme, 300)
    expect(recomputed).toEqual(first)
  })
})
