import { readdirSync } from "node:fs"
import { describe, expect, it } from "vitest"

import * as taste from "./index.js"
import type { Guide } from "./guides.js"
import type { Style } from "./index.js"
import type { Piece } from "./pieces.js"

describe("the taste entry", () => {
  it("lists with a plural, reads with a singular and looks back with Of, and nothing else", () => {
    expect(Object.keys(taste).sort()).toEqual([
      "BlockPropertyError",
      "CallBudgetError",
      "accentBars",
      "accentContrast",
      "accentRatios",
      "assignPeep",
      "balancedLogos",
      "balloonProblems",
      "bare",
      "baseStyleOf",
      "block",
      "blockNoteCodes",
      "blockNotes",
      "blockOf",
      "blocks",
      "brandColor",
      "brandProblems",
      "callBudgetsFrom",
      "castOf",
      "cubesDrawn",
      "drawingAt",
      "figureProblems",
      "figureWords",
      "findKinds",
      "fitAt",
      "fitMeasure",
      "floorPlan",
      "formats",
      "growthOf",
      "guide",
      "guideCall",
      "guides",
      "headlineProblems",
      "hitsOf",
      "iconProblems",
      "joined",
      "keepStoredMesh",
      "keptDrawing",
      "leastFit",
      "lineProblems",
      "markProblems",
      "modelFormats",
      "modelOf",
      "nearestOf",
      "newDeckTheme",
      "newTextSize",
      "numbersApart",
      "offeredStyles",
      "paperOf",
      "pens",
      "picturesOf",
      "piece",
      "pieces",
      "placedPictures",
      "placeholderProblems",
      "placeholderWords",
      "placementRules",
      "problemRules",
      "problemRulesOf",
      "productFormats",
      "productStarts",
      "propsAt",
      "quote",
      "readableAccent",
      "rebuildOf",
      "redrawBlocks",
      "refitBlocks",
      "restyleSteps",
      "roomOfLayer",
      "say",
      "shape",
      "shapes",
      "shelvedMeshes",
      "shownOf",
      "sketchAt",
      "slideStartWrites",
      "slideStarts",
      "soundProblems",
      "spareOf",
      "staleNumbers",
      "startContent",
      "startRules",
      "starterWords",
      "storeModels",
      "storedMeshesIn",
      "storedModelsIn",
      "studioPrints",
      "style",
      "styleOf",
      "styleText",
      "styles",
      "titleSlideWrites",
      "totalsApart",
      "valuesNote",
      "variablesOf",
      "verbatim",
      "waitingMeshesOf",
      "weakOf",
    ])
    const named: readonly [
      Guide | undefined,
      Piece | undefined,
      Style | undefined,
      ReturnType<typeof taste.styleText>,
    ] = [
      taste.guide("air-mode", "deck"),
      taste.piece("cover", taste.variablesOf(taste.style("neutral")!.theme, { w: 1920, h: 1080, product: "deck" })),
      taste.style("neutral"),
      taste.styleText("neutral"),
    ]
    expect(named.every((each) => each !== undefined)).toBe(true)
  })

  it("pairs every style's theme file with its text file", () => {
    const files = readdirSync(new URL("../files/procedures/choose-style/styles", import.meta.url))
    const named = (extension: string) =>
      files
        .filter((file) => file.endsWith(extension))
        .map((file) => file.slice(0, -extension.length))
        .sort()
    expect(named(".json")).toEqual(named(".md"))
    expect(named(".json").length).toBeGreaterThan(0)
  })

  it("reads the kit’s cover, logo and architecture templates with their sizes", () => {
    expect(taste.pieces()).toEqual([
      { name: "cloud-zone", size: { w: 296, h: 248 } },
      { name: "co-brand-header", size: { w: 640, h: 96 } },
      { name: "cover", size: { w: 1440, h: 368 } },
      { name: "logo-cover", size: { w: 1440, h: 600 } },
      { name: "logo-strip", size: { w: 1680, h: 80 } },
      { name: "partner-wall", size: { w: 1680, h: 576 } },
      { name: "service-card", size: { w: 248, h: 152 } },
    ])
  })
})
