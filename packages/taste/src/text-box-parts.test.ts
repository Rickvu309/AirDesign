import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "./block-props.js"
import { directions } from "./parts/delta.js"
import { kitFor } from "./parts/index.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { variablesOf } from "./variables.js"

const textOf = (stored: doom.Node) => doom.propOf(stored, "text")!
const spansOf = (stored: doom.Node) => textOf(stored).spans

const refusal = (name: string, props: Readonly<Record<string, unknown>>) => {
  try {
    kitFor({ name: "Sample" }).part(name, props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`${name} drew ${JSON.stringify(props)}`)
}

describe("the titled box", () => {
  for (const look of looks)
    it(`holds content under its heading strip in every emphasis alone in ${look.label} with no problems`, () => {
      const variables = variablesOf(look.theme, look.format.size)
      for (const emphasis of emphases) {
        const drawn = drawnPart(
          (kit) =>
            kit.part(
              "titled-box",
              { name: "Impact", title: "Financial impact", emphasis },
              {
                children: [
                  kit.part("list-item", { name: "Points", text: "Saves $2.4M a year\nPays back in 14 months" }),
                ],
              },
            ),
          look,
        )
        expect(drawn.problems, emphasis).toEqual([])
        const box = drawn.layer("Impact").box
        const strip = drawn.layer("Impact title")
        const content = drawn.layer("Impact content").box
        const points = drawn.layer("Points").box
        const inset = Number(variables["inset.card"])
        expect(strip.box).toMatchObject({ x: box.x, y: box.y, w: box.w })
        expect(content.y).toBeCloseTo(strip.box.y + strip.box.h)
        expect(points).toMatchObject({ x: box.x + inset, y: content.y + inset })
        expect(box.y + box.h).toBeCloseTo(points.y + points.h + inset)
        expect(doom.propOf(strip.stored, "radius")).toEqual([variables["radius.card"], variables["radius.card"], 0, 0])
      }
    })

  it("ends at the heading strip when the box has no content", () => {
    for (const look of looks) {
      const drawn = drawnPart((kit) => kit.part("titled-box", { name: "Impact", title: "Financial impact" }), look)
      expect(drawn.problems, look.label).toEqual([])
      expect(drawn.layer("Impact").box, look.label).toEqual(drawn.layer("Impact title").box)
    }
  })

  it("refuses a box with no title, and a part that is not a container refuses content", () => {
    expect(refusal("titled-box", { title: "" })).toMatchObject({ field: "title" })
    const kit = kitFor({ name: "Sample" })
    expect(() => kit.part("delta", {}, { children: [kit.part("label")] })).toThrow("delta holds no content")
  })
})

describe("the delta", () => {
  for (const look of looks)
    it(`draws every direction, mark and emphasis alone in ${look.label} with no problems`, () => {
      for (const direction of directions)
        for (const mark of ["arrow", "sign"] as const)
          for (const emphasis of emphases)
            for (const size of ["regular", "small"] as const) {
              const drawn = drawnPart(
                (kit) => kit.part("delta", { name: "Change", value: "3 pts", direction, mark, emphasis, size }),
                look,
              )
              expect(drawn.problems, `${direction} ${mark} ${emphasis}`).toEqual([])
            }
    })

  const said = (props: Readonly<Record<string, unknown>>) => {
    const { stored } = drawnPart((kit) => kit.part("delta", { name: "Change", ...props }), looks[0]!).layer("Change")
    return { chars: textOf(stored).chars, color: spansOf(stored)[0]!.color, bold: spansOf(stored)[0]!.bold }
  }

  it("shows the direction with a mark, never by colour alone, and colours it by whether that way is better", () => {
    const variables = variablesOf(looks[0]!.theme, looks[0]!.format.size)
    const ink = (name: string) => doom.resolveColor({ var: variables[name] } as never, looks[0]!.theme)
    const resolved = (props: Readonly<Record<string, unknown>>) =>
      doom.resolveColor(said(props).color as never, looks[0]!.theme)
    expect(said({}).chars).toBe("▲ 12%")
    expect(said({ direction: "down", mark: "sign", value: "3 pts" }).chars).toBe("−3\u00a0pts")
    expect(said({ direction: "flat", mark: "sign", value: "0%" }).chars).toBe("±0%")
    expect(resolved({ direction: "up" })).toBe(ink("color.status.positive"))
    expect(resolved({ direction: "down" })).toBe(ink("color.status.negative"))
    expect(resolved({ direction: "up", better: "down" })).toBe(ink("color.status.negative"))
    expect(resolved({ direction: "down", better: "down" })).toBe(ink("color.status.positive"))
    expect(resolved({ direction: "flat" })).toBe(ink("color.text.muted"))
    expect(resolved({ direction: "up", emphasis: "muted" })).toBe(ink("color.text.muted"))
    expect(said({ emphasis: "emphasised" }).bold).toBe(true)
  })

  it("refuses a value that carries its own sign or arrow, or runs over two lines, naming the field", () => {
    for (const value of ["-3%", "+12%", "▲ 4", "", "12%\nup"])
      expect(refusal("delta", { value })).toMatchObject({ field: "value" })
  })

  it("uses a caption for a small comparison", () => {
    const comparison = "+6 pts vs 35% target"
    const drawn = drawnPart((kit) => kit.part("delta", { name: "Change", comparison, size: "small" }), looks[0]!)
    expect(textOf(drawn.layer("Change").stored).style).toBe("caption")
  })
})

describe("the key-value pair", () => {
  for (const look of looks)
    it(`sets the label over its value in every emphasis alone in ${look.label} with no problems`, () => {
      for (const emphasis of emphases) {
        const drawn = drawnPart((kit) => kit.part("key-value", { name: "Founded", emphasis }), look)
        expect(drawn.problems, emphasis).toEqual([])
        const label = drawn.layer("Key: Founded")
        const value = drawn.layer("Founded")
        expect([textOf(label.stored).chars, textOf(value.stored).chars]).toEqual(["Founded", "2019"])
        expect(label.resolved.box.y).toBeLessThan(value.resolved.box.y)
        expect(spansOf(label.stored)).toMatchObject([{ end: 7, color: { var: "text2" } }])
        expect(spansOf(value.stored)).toMatchObject([
          { end: 4, color: { var: emphasis === "emphasised" ? "accent1" : emphasis === "muted" ? "text2" : "text" } },
        ])
      }
    })

  it("refuses an empty name or value", () => {
    expect(refusal("key-value", { key: " " })).toMatchObject({ field: "key" })
    expect(refusal("key-value", { value: "" })).toMatchObject({ field: "value" })
  })
})

describe("the quote", () => {
  for (const look of looks)
    it(`sets the words apart with who said them below, in every size and emphasis alone in ${look.label}`, () => {
      for (const emphasis of emphases)
        for (const size of ["small", "regular", "large"] as const) {
          const drawn = drawnPart((kit) => kit.part("quote", { name: "Voice", emphasis, size }), look)
          expect(drawn.problems, `${size} ${emphasis}`).toEqual([])
          const words = drawn.layer("Voice words")
          const by = drawn.layer("Voice by")
          expect(by.box.y).toBeGreaterThan(words.box.y + words.box.h)
          expect(by.box.x).toBe(words.box.x)
          const quoteRun = words.resolved.text!.lines[0]!.runs[0]!
          const bylineRun = by.resolved.text!.lines[0]!.runs[0]!
          const quoted = quoteRun.size
          const named = bylineRun.size
          expect(quoted).toBeGreaterThanOrEqual(24)
          expect(quoted).toBeLessThanOrEqual(61)
          expect(named / quoted).toBeGreaterThanOrEqual(0.46)
          expect(named / quoted).toBeLessThanOrEqual(1)
          expect.soft(quoteRun.font).toMatch(look.theme.fonts.body)
          expect.soft(bylineRun.bold).toBe(emphasis !== "muted")
          expect.soft(bylineRun.color).toEqual(emphasis === "muted" ? quoteRun.color : look.theme.colors.text)
          expect(by.resolved.text!.lines[1]!.runs[0]!.color).toEqual(look.theme.colors.text2)
        }
    })

  it("adds curly quotes unless the words open with their own, and takes a role alone", () => {
    const drawn = (props: Readonly<Record<string, unknown>>) =>
      drawnPart((kit) => kit.part("quote", { name: "Voice", ...props }), looks[0]!)
    expect(textOf(drawn({ words: "Fast." }).layer("Voice words").stored).chars).toBe("“Fast.”")
    expect(textOf(drawn({ words: "“Fast.”" }).layer("Voice words").stored).chars).toBe("“Fast.”")
    const role = drawn({ person: "", role: "Head of a regional clinic" }).layer("Voice by").stored
    expect(textOf(role)).toMatchObject({ chars: "Head of a regional clinic", spans: [{ color: { var: "text2" } }] })
  })

  it("refuses a quote that names no one", () => {
    expect(refusal("quote", { person: "", role: " " })).toMatchObject({ field: "person" })
  })
})

describe("the caption", () => {
  const long = "Sent to your bank account on the first working day of every month"
  const lastLineWords = (width: number, look = looks[0]!) => {
    const drawn = drawnPart(
      (kit) => ({
        type: "frame",
        name: "Column",
        props: {
          box: { x: 0, y: 0, w: width, h: 0, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "hug" },
          layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
        },
        children: [kit.part("caption", { name: "Caption", text: long })],
      }),
      look,
    )
    const lines = drawn.layer("Caption").resolved.text!.lines
    const last = lines
      .at(-1)!
      .runs.map(({ text }) => text)
      .join("")
    return { lines: lines.length, words: last.trim().split(" ").length, problems: drawn.problems }
  }

  it.each(looks)("keeps captions from breaking words or leaving one word alone in $label", (look) => {
    for (let width = 160; width <= 720; width += 8) {
      const { lines, words, problems } = lastLineWords(width, look)
      if (lines > 1 && width >= 240) expect(words, `${look.label} at ${String(width)} px`).toBeGreaterThan(1)
      expect(problems, `${look.label} at ${String(width)} px`).toEqual([])
    }
  })
})
