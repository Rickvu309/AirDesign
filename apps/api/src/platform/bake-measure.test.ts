import * as doom from "@airdesign/doom"
import { exactFamily } from "@airdesign/fonts"
import { expect, it } from "vitest"
import { testTheme } from "@airdesign/doom/testing"
import { loadMeasure } from "./bake-measure.js"
import { FontSource } from "./font-source.js"

it("resolves each served run with its face, its shaped glyphs and the line's baseline", async () => {
  const {
    doom: fold,
    slides: [slide],
  } = doom.doomFromTree({
    theme: { ...testTheme, fonts: { heading: "Geist", body: "Geist" } },
    slides: [
      {
        children: [
          {
            type: "shape",
            props: {
              box: { x: 0, y: 0, w: 300, h: 200, rotation: 0, flipH: false, flipV: false },
              text: doom.textFromMarkdown(
                "AVATAR **office** *Wave* to the quarterly revenue and the year ahead",
                "body",
              ),
            },
          },
        ],
      },
    ],
  })
  const paint = (measure: doom.Measure) => doom.resolveSlide(fold, slide!, measure)
  const measure = await loadMeasure(
    new FontSource(undefined),
    fold,
    (drawing) => paint((...args) => drawing(...args)),
    () => false,
    { requireFonts: true },
  )
  if (measure === "fonts") throw new Error("Geist did not load")
  const lines = paint(measure)[0]?.text?.lines ?? []
  expect(lines.length).toBeGreaterThan(1)
  for (const line of lines) {
    expect(line.baseline).toBeGreaterThan(0)
    expect(line.baseline).toBeLessThan(line.h)
    const glyphs = line.runs.flatMap((run) => run.glyphs ?? [])
    expect(glyphs.length).toBeGreaterThanOrEqual(line.runs.reduce((sum, run) => sum + run.text.trim().length, 0) - 2)
    expect(glyphs.every((glyph) => glyph.id > 0)).toBe(true)
    expect(glyphs.reduce((sum, glyph) => sum + glyph.advance, 0)).toBe(line.ink)
    for (const run of line.runs) {
      expect(run.face?.family.startsWith(exactFamily("/fonts/file"))).toBe(true)
      expect(run.glyphs?.every((glyph) => glyph.cluster < run.text.length)).toBe(true)
    }
  }
  const faces = lines.flatMap((line) => line.runs.map((run) => [run.face?.style, run.face?.weight]))
  expect(faces).toContainEqual(["italic", 400])
  expect(faces).toContainEqual(["normal", 700])
})
