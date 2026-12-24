import { benchDeck } from "@airdesign/agent/testing/evals"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { fontShelf, shelfFolder } from "../../../tooling/pdf/font-shelf.mjs"
import { servedFontMetrics } from "./platform/font-metrics.js"
import { FontSource } from "./platform/font-source.js"

const metrics = servedFontMetrics(new FontSource(fontShelf(shelfFolder)))

const box = (y: number, w: number, h: number) => ({ x: 80, y, w, h, rotation: 0, flipH: false, flipV: false })
const words = (markdown: string, style: doom.TextStyleName) => ({
  ...doom.textFromMarkdown(markdown, style),
  resize: "fixed" as const,
})

const condensed = () =>
  doom.doomFromTree({
    theme: { ...testTheme, fonts: { heading: "Barlow Condensed", body: "Barlow Condensed" } },
    slides: [
      {
        name: "Freight",
        children: [
          {
            type: "shape",
            name: "Title",
            props: {
              role: "title",
              box: box(60, 1000, 110),
              text: words("Freight costs fell in every region", "title"),
            },
          },
          {
            type: "shape",
            name: "Point",
            props: { box: box(240, 460, 60), text: words("Transcontinental consolidation", "body") },
          },
        ],
      },
    ],
  }).doom

it("counts no layout defect in a clean deck set in a condensed typeface", async () => {
  const guessed = await benchDeck(condensed(), {
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
  })
  expect(guessed.defects.hard).toBeGreaterThan(0)
  const { defects, survival } = await benchDeck(condensed(), {
    measure: (folds, layers, texts, scope) => metrics.measure(folds, Number.POSITIVE_INFINITY, layers, texts, scope),
  })
  expect(defects).toMatchObject({ checked: true, physics: {}, hard: 0 })
  expect(survival.notes).toEqual([])
})
