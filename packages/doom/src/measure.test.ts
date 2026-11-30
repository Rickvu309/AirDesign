import { describe, expect, it } from "vitest"
import type { FontWidths } from "./line-breaks.js"
import { type Text, type Theme, measureWith, measureWithLayout, textFromMarkdown } from "./index.js"
import { textOf, theme } from "./sample-deck.js"

const plain: Theme = {
  ...theme(),
  fonts: { heading: "Inter", body: "Inter" },
  textStyles: {
    ...theme().textStyles,
    body: { size: 20, font: "body", weight: 400, lineHeight: 1.5, tracking: 0 },
  },
}
const advance = 11
const lineHeight = 30
const measure = measureWith({})
const words = (chars: string, extra: Partial<Text> = {}): Text => ({ ...textOf(chars), ...extra })

describe("measureWith", () => {
  it("measures one line with the advance of every character and the line height of its style", () => {
    const result = measure(words("Revenue"), plain, null)
    expect(result.w).toBeCloseTo(7 * advance)
    expect(result.h).toBe(lineHeight)
    expect(result.lines).toHaveLength(1)
    expect(result.lines[0]).toMatchObject({ start: 0, end: 7, y: 0, h: lineHeight, x: 0 })
  })

  it("breaks at spaces when the width is too small and leaves the trailing space out of the width", () => {
    const result = measure(words("aaaa bbbb cccc"), plain, 80)
    expect(result.lines.map(({ start, end }) => [start, end])).toEqual([
      [0, 5],
      [5, 10],
      [10, 14],
    ])
    expect(result.lines.map(({ y }) => y)).toEqual([0, lineHeight, 2 * lineHeight])
    expect(result.h).toBe(3 * lineHeight)
    expect(result.w).toBe(80)
  })

  it("moves a word down so a pretty paragraph's last line never holds one word alone", () => {
    const lines = (wrap?: "pretty") =>
      measure(words("aaaa bbbb cccc dd", wrap === undefined ? {} : { paras: [{ wrap }] }), plain, 160).lines.map(
        ({ start, end }) => [start, end],
      )
    expect(lines()).toEqual([
      [0, 15],
      [15, 17],
    ])
    expect(lines("pretty")).toEqual([
      [0, 10],
      [10, 17],
    ])
    expect(measure(words("aaaa bbbbbbbbbbbbbb", { paras: [{ wrap: "pretty" }] }), plain, 160).lines).toHaveLength(2)
  })

  it("keeps two words on a line that is wide enough, and hugs the widest line when no width is given", () => {
    expect(measure(words("aaaa bbbb cccc"), plain, 100).lines).toHaveLength(2)
    const hug = measure(words("aaaa bbbb\ncc"), plain, null)
    expect(hug.w).toBeCloseTo(9 * advance)
    expect(hug.lines).toHaveLength(2)
  })

  it("starts a new line at a paragraph break and adds the paragraph's spacing between paragraphs only", () => {
    const text = words("one\ntwo", { paras: [{ spaceAfter: 8 }, { spaceBefore: 4, spaceAfter: 50 }] })
    const result = measure(text, plain, null)
    expect(result.lines.map(({ y }) => y)).toEqual([0, lineHeight + 8 + 4])
    expect(result.h).toBe(2 * lineHeight + 12)
  })

  it("gives an empty paragraph one line of its style's height", () => {
    const result = measure(words("a\n\nb"), plain, null)
    expect(result.lines).toHaveLength(3)
    expect(result.h).toBe(3 * lineHeight)
  })

  it("keeps room for a paragraph's fewest lines, at its line height, and lets a longer paragraph take its own", () => {
    const short = measure(words("one\ntwo", { paras: [{ minLines: 3 }, {}] }), plain, null)
    expect(short.lines.map(({ y }) => y)).toEqual([0, 3 * lineHeight])
    expect(short.h).toBe(4 * lineHeight)
    const long = measure(words("aaaa bbbb cccc", { paras: [{ minLines: 2 }] }), plain, 80)
    expect(long.lines).toHaveLength(3)
    expect(long.h).toBe(3 * lineHeight)
  })

  it("measures a bold span with the bold face and sizes the line by its largest run", () => {
    const widths: FontWidths = { "Inter|bold": { ascent: 0.9, descent: 0.2, advances: { b: 1 } } }
    const text = words("ab", { spans: [{ end: 1 }, { end: 2, bold: true, size: 40 }] })
    const result = measureWith(widths)(text, plain, null)
    expect(result.w).toBeCloseTo(20 * 0.55 + 40 * 1)
    expect(result.lines[0]?.h).toBe(60)
    expect(result.lines[0]?.runs.map((run) => [run.text, run.size, run.bold])).toEqual([
      ["a", 20, false],
      ["b", 40, true],
    ])
  })

  it("adds a pair's kerning and the tracking of each character", () => {
    const widths: FontWidths = {
      Inter: { ascent: 0.9, descent: 0.2, advances: { a: 0.5, v: 0.5 }, kerning: { av: -0.1 } },
    }
    const kerned = measureWith(widths)(words("av"), plain, null)
    expect(kerned.w).toBeCloseTo(20 * (0.5 + 0.5 - 0.1))
    const tracked = measureWith(widths)(words("av", { spans: [{ end: 2, tracking: 2 }] }), plain, null)
    expect(tracked.w).toBeCloseTo(20 * 0.9 + 4)
  })

  it("resolves a span's colour against the theme and the default colour to the theme text colour", () => {
    const text = words("ab", { spans: [{ end: 1, color: { var: "accent1" } }, { end: 2 }] })
    const runs = measure(text, plain, null).lines[0]?.runs
    expect(runs?.map((run) => run.color)).toEqual([plain.colors.accent1, plain.colors.text])
  })

  it("applies upper case to the characters it measures", () => {
    const text = words("ab", { spans: [{ end: 2, case: "upper" }] })
    expect(measure(text, plain, null).lines[0]?.runs[0]?.text).toBe("AB")
  })

  it("aligns each line inside the width and puts padding around the lines", () => {
    const text = words("ab\ncd", {
      paras: [{ align: "center" }, { align: "right" }],
      padding: { t: 10, r: 6, b: 4, l: 12 },
    })
    const result = measure(text, plain, 200)
    expect(result.h).toBe(2 * lineHeight + 14)
    expect(result.lines[0]).toMatchObject({ x: 12, w: 182, y: 10, align: "center" })
    expect(result.lines[1]).toMatchObject({ y: 10 + lineHeight, align: "right" })
  })

  it("hangs a bullet and counts a numbered list by level", () => {
    const text = words("a\nb\nc\nd", {
      paras: [{ list: "bullet" }, { list: "number" }, { list: "number" }, { list: "number", level: 1 }],
    })
    const labels = measure(text, plain, 400).lines.map((line) => line.label?.run.text)
    expect(labels).toEqual(["•", "1.", "2.", "1."])
    const [first, , , nested] = measure(text, plain, 400).lines
    expect((nested?.x ?? 0) > (first?.x ?? 0)).toBe(true)
  })

  it("marks a bullet apart from the bullet it sits under, at every level", () => {
    const levels = [0, 1, 2, 3, 8]
    const text = words(levels.map(String).join("\n"), { paras: levels.map((level) => ({ list: "bullet", level })) })
    const marks = measure(text, plain, 400).lines.map((line) => line.label?.run.text)
    expect(marks).toEqual(["•", "–", "•", "–", "•"])
  })

  it("counts a numbered list on from the number its first item starts at", () => {
    const labels = (paras: Text["paras"]) =>
      measure(words("a\nb\nc", { paras }), plain, 400).lines.map((line) => line.label?.run.text)
    expect(labels([{ list: "number", startAt: 2 }, { list: "number", startAt: 2 }, {}])).toEqual([
      "2.",
      "3.",
      undefined,
    ])
    expect(labels([{ list: "number" }, { list: "bullet", level: 1 }, { list: "number" }])).toEqual(["1.", "–", "2."])
    expect(labels([{ list: "number", startAt: 5 }, { list: "bullet" }, { list: "number", startAt: 5 }])).toEqual([
      "5.",
      "•",
      "5.",
    ])
  })

  it("paints the number an agent writes on a one-item list", () => {
    const labels = ["1. First risk", "2. Second risk", "3. Third risk"].map(
      (markdown) => measure(textFromMarkdown(markdown, "body"), plain, 400).lines[0]?.label?.run.text,
    )
    expect(labels).toEqual(["1.", "2.", "3."])
  })

  it("is the same on every call: no state carries between measurements", () => {
    const text = words("the quick brown fox jumps over the lazy dog")
    expect(measure(text, plain, 150)).toEqual(measure(text, plain, 150))
  })
})

it("kerns across colour spans with the same metrics", () => {
  const width = measureWith({
    Inter: { ascent: 1, descent: 0, advances: { A: 0.5, V: 0.5 }, kerning: { AV: -0.1 } },
  })
  const text = words("AV", { spans: [{ end: 1, color: { var: "accent1" } }, { end: 2 }] })
  expect(width(text, plain, null).w).toBe(18)
  expect(width({ ...text, spans: [text.spans[0]!, { end: 2, size: 22 }] }, plain, null).w).toBe(21)
})

it("counts a discretionary hyphen only when that mark ends the line", () => {
  const width = measureWith({
    Inter: { ascent: 1, descent: 0, advances: { a: 0.5, b: 0.5, "‐": 0.3 } },
  })
  const text = words("aa\u00adbb", { wrap: "words" })
  expect(width(text, plain, null).w).toBe(40)
  expect(width(text, plain, 30).lines.map(({ end, ink }) => [end, ink])).toEqual([
    [3, 26],
    [5, 20],
  ])
})

it("sets tabular figures at the width of zero and carries them to the painted run", () => {
  const width = measureWith({
    Inter: { ascent: 1, descent: 0, advances: { "0": 0.6, "1": 0.3, ".": 0.25 } },
  })
  const proportional = words("11.1")
  const tabular = words("11.1", { spans: [{ end: 4, figures: "tabular" }] })
  expect(width(proportional, plain, null).w).toBeCloseTo(20 * (0.3 * 3 + 0.25))
  expect(width(tabular, plain, null).w).toBeCloseTo(20 * (0.6 * 3 + 0.25))
  expect(width(tabular, plain, null).lines[0]!.runs[0]).toMatchObject({ figures: "tabular" })
  expect(width(proportional, plain, null).lines[0]!.runs[0]).not.toHaveProperty("figures")
})

it("keeps a padded word on one line at the width it measured for itself, whatever engine lays it out", () => {
  const charAdvance = 14.43
  const face = { family: "Inter", weight: 400, style: "normal", variations: "" } as const
  const strict = measureWithLayout(({ text, width }) => {
    const fits = Math.min(text.length, Math.max(1, Math.floor(width / charAdvance)))
    const ends = text.length * charAdvance <= width ? [text.length] : [fits, text.length]
    return {
      direction: "ltr",
      lines: ends.map((end, at) => {
        const start = at === 0 ? 0 : ends[at - 1]!
        return { start, end, advance: (end - start) * charAdvance, faces: [{ start, end, face }] }
      }),
    }
  })
  const tag = words("Low", { padding: { t: 0, r: 12, b: 0, l: 12 } })
  const own = strict(tag, plain, null)
  expect(own.lines).toHaveLength(1)
  expect(strict(tag, plain, own.w).lines.map(({ start, end }) => [start, end])).toEqual([[0, 3]])
})
