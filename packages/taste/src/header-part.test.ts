import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { styles } from "./styles.js"
import { drawnPart, looks } from "./testing/drawn-part.js"

const minorOf = (id: string) => (id === "technical" ? 24 : 28)
const wide = looks.find(({ id, format }) => id === "consulting" && format.name === "wide")!

describe("the header part", () => {
  it("keeps display titles large and compact headings at body leading", () => {
    const title = (size: "small" | "regular" | "large") =>
      drawnPart(
        (kit) => kit.part("header", { name: "Heading", text: "Pilot stores lead\nby 1.2 points", size }),
        wide,
      ).layer("Heading")
    const sizes = ["small", "regular", "large"] as const
    expect(sizes.map((size) => title(size).resolved.text?.lines[0]?.runs[0]?.size)).toEqual([36, 44, 88])
    expect(title("small").box.h).toBeCloseTo(2 * 36 * 1.4)
    expect(title("large").box.w).toBe(1680)
  })

  it("keeps short connecting words and the last pair together in consulting titles", () => {
    const plain = "Invest in **Benelux** this year"
    const title = (lastWords?: string) =>
      drawnPart(
        (kit) =>
          kit.part("header", {
            name: "Heading",
            text: plain,
            size: "large",
            ...(lastWords === undefined ? {} : { lastWords }),
          }),
        wide,
      ).layer("Heading").stored
    expect(doom.propOf(title(), "text")?.chars).toBe("Invest in\u00a0Benelux this\u00a0year")
    expect(doom.propOf(title("apart"), "text")?.chars).toBe("Invest in Benelux this year")
    expect(doom.propOf(title("together"), "text")?.chars).toBe("Invest in\u00a0Benelux this\u00a0year")
  })

  it("allows compact headings to wrap within narrow columns", () => {
    const title = drawnPart(
      (kit) => kit.part("header", { name: "Heading", text: "Pilot in two regions", size: "small" }),
      wide,
    ).layer("Heading")
    expect(doom.propOf(title.stored, "text")?.chars).toBe("Pilot in two regions")
  })

  for (const look of looks)
    it(`sets a minor header in bold at the style's own minor size in ${look.label}`, () => {
      const drawn = drawnPart(
        (kit) => kit.part("header", { name: "Heading", text: "Proven demand", size: "minor" }),
        look,
      )
      expect(drawn.problems).toEqual([])
      const runs = drawn.layer("Heading").resolved.text?.lines.flatMap((line) => line.runs) ?? []
      expect(runs.map(({ size }) => size)).toEqual(runs.map(() => minorOf(look.id)))
      expect(doom.propOf(drawn.layer("Heading").stored, "bound")).toMatchObject({
        "text.spans.0.size": "part.header.minor",
      })
      expect(doom.propOf(drawn.layer("Heading").stored, "text")?.spans[0]).toMatchObject({ bold: true })
    })

  it("keeps room for the lines it is given, and names words that need more", () => {
    const look = looks[0]!
    const lineOf = (said: string, lines: number) =>
      drawnPart((kit) => kit.part("header", { name: "Heading", text: said, size: "minor", lines }), look)
    const one = lineOf("Proven demand", 0)
    const two = lineOf("Proven demand", 2)
    expect(two.problems).toEqual([])
    expect(two.layer("Heading").box.h).toBe(2 * one.layer("Heading").box.h)
    const long = lineOf(Array.from({ length: 40 }, () => "Proven demand").join(" "), 2)
    expect(long.problems).toEqual([expect.objectContaining({ code: "overflow" })])
  })

  it("keeps a minor header on its style's own type scale, with a heading 1.39 to 1.52 times its size", () => {
    for (const { id, theme } of styles) {
      const scale = Object.values(theme.textStyles).map(({ size }) => size)
      expect(scale, id).toContain(minorOf(id))
      const ratio = theme.textStyles.heading.size / minorOf(id)
      expect(ratio, id).toBeGreaterThanOrEqual(1.39)
      expect(ratio, id).toBeLessThanOrEqual(1.52)
    }
  })
})
