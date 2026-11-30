import { readdirSync } from "node:fs"
import { describe, expect, it } from "vitest"

import * as taste from "./index.js"
import type { Guide, Piece, Style, StyleText } from "./index.js"

const structuralPieces = [
  { name: "cover", size: { w: 1440, h: 368 } },
  { name: "numbered-callout", size: { w: 720, h: 86 } },
  { name: "section-tracker", size: { w: 480, h: 41 } },
  { name: "source-line", size: { w: 1680, h: 31 } },
  { name: "title-block", size: { w: 1680, h: 105 } },
]

describe("the taste entry", () => {
  it("lists with a plural, reads with a singular and looks back with Of, and nothing else", () => {
    expect(Object.keys(taste).sort()).toEqual([
      "BlockPropertyError",
      "block",
      "blocks",
      "formats",
      "guide",
      "guides",
      "iconProblems",
      "needs",
      "newDeckTheme",
      "picturesOf",
      "piece",
      "pieces",
      "placementRules",
      "problemRules",
      "rebuildOf",
      "startContent",
      "startRules",
      "style",
      "styleOf",
      "styleText",
      "styles",
      "tokenLayerOf",
      "tokensOf",
      "variableLayersOf",
      "variablesOf",
    ])
    const named: readonly [Guide | undefined, Piece | undefined, Style | undefined, StyleText | undefined] = [
      taste.guide("slides"),
      taste.piece("title-block", taste.variablesOf(taste.style("neutral")!.theme, { w: 1920, h: 1080 })),
      taste.style("neutral"),
      taste.styleText("neutral"),
    ]
    expect(named.every((each) => each !== undefined)).toBe(true)
  })

  it("pairs every style's theme file with its text file", () => {
    const files = readdirSync(new URL("../files/styles", import.meta.url))
    const named = (extension: string) =>
      files
        .filter((file) => file.endsWith(extension))
        .map((file) => file.slice(0, -extension.length))
        .sort()
    expect(named(".json")).toEqual(named(".md"))
    expect(named(".json").length).toBeGreaterThan(0)
  })

  it("reads only the structural kit pieces, each with its size, and no copy of a chart or diagram recipe", () => {
    expect(taste.pieces()).toEqual(structuralPieces)
  })
})
