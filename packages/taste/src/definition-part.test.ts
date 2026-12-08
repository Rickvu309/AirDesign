import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "./tree/index.js"
import { kitFor } from "./parts/index.js"
import { styles } from "./variables/index.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { variablesOf } from "./variables/index.js"

const charsOf = (stored: doom.Node) => doom.propOf(stored, "text")?.chars
const sizeOf = (drawn: ReturnType<typeof drawnPart>, name: string) =>
  drawn.layer(name).resolved.text!.lines[0]!.runs[0]!.size

const refusal = (props: Readonly<Record<string, unknown>>) => {
  try {
    kitFor({ name: "Sample" }).part("definition", props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`definition drew ${JSON.stringify(props)}`)
}

const borrowed = {
  term: "MICE",
  spelled: "Meetings, incentives, conferences and exhibitions",
  meaning:
    "Travel by groups for business events that are planned in advance, from a board meeting to a trade fair with thousands of visitors.",
  source: "International Association of Professional Congress Organisers",
}

describe("the definition", () => {
  for (const look of looks)
    it(`draws a working and a borrowed definition in every emphasis alone in ${look.label} with no problems`, () => {
      for (const emphasis of emphases)
        for (const props of [{}, { spelled: "" }, borrowed]) {
          const drawn = drawnPart((kit) => kit.part("definition", { name: "Definition", ...props, emphasis }), look)
          expect(drawn.problems, `${emphasis} ${JSON.stringify(props)}`).toEqual([])
          const term = drawn.layer("Definition term").box
          const meaning = drawn.layer("Definition meaning").box
          expect(meaning.y).toBeGreaterThan(term.y + term.h)
          const ratio = sizeOf(drawn, "Definition term") / sizeOf(drawn, "Definition meaning")
          expect(ratio).toBeGreaterThanOrEqual(1)
          expect(ratio).toBeLessThanOrEqual(2)
        }
    })

  for (const look of looks)
    it(`fits a working and a borrowed definition at the definition card's 624 px minimum in ${look.label} with no problems`, () => {
      const narrow = {
        sizing: { w: "fixed", h: "hug" },
        box: { x: 0, y: 0, w: 624, h: 0, rotation: 0, flipH: false, flipV: false },
      } as const
      for (const props of [{}, borrowed]) {
        const drawn = drawnPart((kit) => kit.part("definition", { name: "Definition", ...props }, narrow), look)
        expect(drawn.problems, JSON.stringify(props)).toEqual([])
        expect(drawn.layer("Definition").box.w).toBe(624)
      }
    })

  it("sets the term apart in a larger size than its meaning, as the card's references measure (1.0 to 2.0)", () => {
    for (const { theme } of styles) {
      const ratio = theme.textStyles.heading.size / theme.textStyles.body.size
      expect(ratio).toBeGreaterThan(1)
      expect(ratio).toBeLessThanOrEqual(2)
    }
  })

  it("spells an acronym out under the term, closer to the term than the meaning is", () => {
    const drawn = drawnPart((kit) => kit.part("definition", { name: "Definition", ...borrowed }), looks[0]!)
    const term = drawn.layer("Definition term").box
    const spelled = drawn.layer("Definition spelled")
    const meaning = drawn.layer("Definition meaning").box
    expect(charsOf(spelled.stored)).toBe(borrowed.spelled)
    expect(spelled.box.y).toBeGreaterThanOrEqual(term.y + term.h)
    expect(spelled.box.y - (term.y + term.h)).toBeLessThan(meaning.y - (spelled.box.y + spelled.box.h))
  })

  it("quotes a borrowed meaning word for word and names its source under it, and leaves a working one unquoted", () => {
    const drawn = drawnPart((kit) => kit.part("definition", { name: "Definition", ...borrowed }), looks[0]!)
    expect(charsOf(drawn.layer("Definition meaning").stored)).toBe(`“${borrowed.meaning}”`)
    expect(charsOf(drawn.layer("Definition source").stored)).toBe(`Source: ${borrowed.source}`)
    expect(drawn.layer("Definition source").box.y).toBeGreaterThan(drawn.layer("Definition meaning").box.y)
    const quoted = drawnPart(
      (kit) =>
        kit.part("definition", { ...borrowed, meaning: `“${borrowed.meaning}”`, source: `Source: ${borrowed.source}` }),
      looks[0]!,
    )
    expect(charsOf(quoted.layer("Definition meaning").stored)).toBe(`“${borrowed.meaning}”`)
    expect(charsOf(quoted.layer("Definition source").stored)).toBe(`Source: ${borrowed.source}`)
    const working = drawnPart((kit) => kit.part("definition", {}), looks[0]!)
    expect(charsOf(working.layer("Definition meaning").stored)).not.toMatch(/^“/)
    expect(working.layers.map(({ name }) => name)).not.toContain("Definition source")
    const plain = drawnPart((kit) => kit.part("definition", { term: "Run rate", spelled: "" }), looks[0]!)
    expect(plain.layers.map(({ name }) => name)).not.toContain("Definition spelled")
    expect(plain.layers.map(({ name }) => name)).not.toContain("Definition title")
  })

  it("writes a believable working definition by default: its class and what sets it apart, 15 to 42 words", () => {
    const drawn = drawnPart((kit) => kit.part("definition", {}), looks[0]!)
    const meaning = charsOf(drawn.layer("Definition meaning").stored) ?? ""
    const words = meaning.split(/\s+/)
    expect(meaning).toMatch(/^[A-Z].*\.$/)
    expect(meaning.split(/(?<=\.) /).length).toBeLessThanOrEqual(2)
    expect(words.length).toBeGreaterThanOrEqual(15)
    expect(words.length).toBeLessThanOrEqual(42)
  })

  it("colours the term by emphasis and greys every line when muted", () => {
    const inkOf = (emphasis: string, layer: string) => {
      const drawn = drawnPart((kit) => kit.part("definition", { emphasis }), looks[0]!)
      return doom.propOf(drawn.layer(layer).stored, "text")?.spans[0]?.color
    }
    expect(inkOf("emphasised", "Definition term")).toEqual({ var: "accent1" })
    expect(inkOf("default", "Definition meaning")).toBeUndefined()
    expect(inkOf("muted", "Definition term")).toEqual({ var: "text2" })
    expect(inkOf("muted", "Definition meaning")).toEqual({ var: "text2" })
  })

  it("keeps the gaps on the spacing scale in every look", () => {
    for (const look of looks) {
      const variables = variablesOf(look.theme, look.format.size)
      expect(Number(variables["part.definition.gap"])).toBeGreaterThan(Number(variables["part.definition.spelled"]))
    }
  })

  it("builds from the header, caption and label parts only", () => {
    const tree = kitFor({ name: "Sample" }).part("definition", { name: "Definition", ...borrowed })
    expect(tree.children?.map(({ name }) => name)).toEqual([
      "Definition title",
      "Definition meaning",
      "Definition source",
    ])
    expect(tree.children?.[0]?.children?.map(({ name }) => name)).toEqual(["Definition term", "Definition spelled"])
  })

  it("refuses an empty term or meaning, naming the field", () => {
    expect(refusal({ term: " " })).toMatchObject({ field: "term" })
    expect(refusal({ meaning: "" })).toMatchObject({ field: "meaning" })
  })
})
