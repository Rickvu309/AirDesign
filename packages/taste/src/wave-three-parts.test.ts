import { propOf } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "./tree/index.js"
import { kitFor } from "./parts/index.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { layersOf } from "./testing/layers.js"
import { variablesOf } from "./variables/index.js"

describe.each(looks)("text and diagram parts in $label", (look) => {
  it.each(["code-snippet", "equation", "panel", "code-mark"])("fits the default %s drawing", (part) =>
    expect(drawnPart((kit) => kit.part(part), look).problems).toEqual([]),
  )

  it("sets each numbered footnote beside its hanging note", () => {
    const layers = layersOf("code-block", look.theme, look.format)
    const number = layers.find(({ name }) => name === "Line 3 note number")!
    const note = layers.find(({ name }) => name === "Line 3 note text")!
    expect(number.chars).toBe("[3]")
    expect(number.box.x + number.box.w).toBeLessThan(note.box.x)
    expect(number.box.y).toBe(note.box.y)
  })

  it("centres each dashed lifeline beneath its participant", () => {
    const layers = layersOf("sequence-diagram", look.theme, look.format)
    const stems = layers.filter(({ name }) => name.startsWith("Lifeline: ") && name.endsWith(" stem"))
    expect(stems.length).toBeGreaterThan(0)
    for (const stem of stems) {
      const head = layers.find(({ name }) => name === stem.name.replace(/ stem$/, " head"))!
      expect(stem.box.x + stem.box.w / 2).toBeCloseTo(head.box.x + head.box.w / 2)
      expect(stem.box.y).toBeCloseTo(head.box.y + head.box.h)
      expect(stem.box.h).toBeGreaterThan(0)
      expect(stem.dash).toBe("dash")
      const [, start, end, height] = /^M(\S+) 0L(\S+) (\S+)$/.exec(stem.path ?? "") ?? []
      expect(Number(start)).toBeCloseTo(stem.box.w / 2)
      expect(Number(end)).toBeCloseTo(stem.box.w / 2)
      expect(Number(height)).toBeCloseTo(stem.box.h)
    }
  })

  it("preserves code indentation, blank lines and literal punctuation with a matching number and highlight", () => {
    const drawn = drawnPart(
      (kit) => kit.part("code-snippet", { code: "if (ready) {\r\n\treturn **value**;\r\n\r\n}", highlight: 2 }),
      look,
    )
    expect(drawn.problems).toEqual([])
    const code = drawn.layer("Code line 2 text")
    const number = drawn.layer("Code line 2 number")
    const mono = variablesOf(look.theme, look.format.size)["font.mono"]
    expect(propOf(code.stored, "text")).toMatchObject({ chars: "    return **value**;", wrap: "none" })
    expect(code.resolved.text?.lines[0]?.runs[0]?.font).toBe(mono)
    expect(number.resolved.text?.lines[0]?.runs[0]).toMatchObject({ text: "2", font: mono })
    expect(drawn.layer("Code line 2").resolved.fills).toHaveLength(1)
    expect(drawn.layer("Code line 1").resolved.fills).toHaveLength(0)
    expect(drawn.layer("Code line 3").box.h).toBe(drawn.layer("Code line 2").box.h)
    const plain = drawnPart((kit) => kit.part("code-snippet", { numbers: "hide", code: "{value}" }), look)
    expect(plain.layers.some(({ name }) => name.endsWith("number"))).toBe(false)
    expect(propOf(plain.layer("Code line 1 text").stored, "text")?.chars).toBe("{value}")
  })

  it("keeps a formula intact with italic quantities and upright operators, functions, units and numerals", () => {
    const drawn = drawnPart(
      (kit) =>
        kit.part("equation", {
          terms: [
            { kind: "upright", text: "sin(" },
            { kind: "variable", text: "θ" },
            { kind: "upright", text: ") × 2 V = " },
            { kind: "variable", text: "v" },
          ],
        }),
      look,
    )
    expect(drawn.problems).toEqual([])
    const layer = drawn.layer("Equation")
    expect(propOf(layer.stored, "text")?.chars).toBe("sin(θ) × 2 V = v")
    expect(layer.resolved.text?.lines).toHaveLength(1)
    expect(layer.resolved.text?.lines[0]?.runs.map(({ size }) => size)).toEqual(
      Array(4).fill(look.theme.textStyles.heading.size),
    )
    expect(layer.resolved.text?.lines[0]?.runs.map(({ text, italic }) => [text, italic])).toEqual([
      ["sin(", false],
      ["θ", true],
      [") × 2 V = ", false],
      ["v", true],
    ])
  })

  it("groups its title and children inside a padded panel in every emphasis", () => {
    for (const emphasis of emphases) {
      const drawn = drawnPart(
        (kit) => kit.part("panel", { emphasis }, { children: [kit.part("label", { text: "Monthly membership" })] }),
        look,
      )
      expect(drawn.problems).toEqual([])
      const panel = drawn.layer("Panel")
      const title = drawn.layer("Panel title")
      const label = drawn.layer("Label")
      expect(title.box.x).toBeGreaterThan(panel.box.x)
      expect(label.box.x).toBe(title.box.x)
      expect(label.box.y).toBeGreaterThan(title.box.y + title.box.h)
    }
  })

  it("keeps inline code literal and gives it the style's mono font within regular prose", () => {
    const drawn = drawnPart(
      (kit) =>
        kit.part("code-mark", { before: "Call ", code: "add(*args)", after: " to append.", emphasis: "emphasised" }),
      look,
    )
    expect(drawn.problems).toEqual([])
    const layer = drawn.layer("Code mark")
    expect(propOf(layer.stored, "text")?.chars).toBe("Call add(*args) to append.")
    const runs = layer.resolved.text?.lines[0]?.runs ?? []
    const mono = variablesOf(look.theme, look.format.size)["font.mono"]
    expect(
      runs
        .filter(({ font }) => font === mono)
        .map(({ text }) => text)
        .join(""),
    ).toBe("add(*args)")
  })
})

it("refuses a highlight outside the snippet and an empty equation", () => {
  const kit = kitFor({ name: "Sample" })
  expect(() => kit.part("code-snippet", { code: "return true;", highlight: 2 })).toThrow(/highlight/)
  expect(() => kit.part("equation", { terms: [] })).toThrow(/terms/)
})

it("uses one mono face in every style so existing code agrees with fresh placements", () => {
  const faces = looks.map(
    (look) => drawnPart((kit) => kit.part("code-mark"), look).layer("Code mark").resolved.text?.lines[0]?.runs[0]?.font,
  )
  expect(new Set(faces)).toEqual(new Set(["Source Code Pro"]))
})
