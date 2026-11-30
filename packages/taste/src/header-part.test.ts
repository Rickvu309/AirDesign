import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { styles } from "./styles.js"
import { drawnPart, looks } from "./testing/drawn-part.js"

const minorOf = (id: string) => (id === "technical" ? 24 : 28)

describe("the header part", () => {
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
