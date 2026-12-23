import { expect, it } from "vitest"

import * as budget from "./budget.js"

it("holds every cap on what one call answers in one place", () => {
  expect({ ...budget }).toEqual({
    callDrawing: { stretchMs: 1_000, callMs: 20_000 },
    callHelping: { stretchMs: 1_000, callMs: 5_000 },
    deckPage: 50,
    exportsPerCall: 3,
    foundBytes: 4_000,
    foundLines: 400,
    foundShown: 5,
    imagesPerCall: 10,
    laidAheadChars: 2_000_000,
    layoutChecked: {
      texts: 1_000,
      chars: 20_000,
      connectors: 500,
      limit: 6_000_000,
      labels: 9_000_000,
      turn: 300,
      stepsPerLayer: 20_000,
      stepsPerLine: 40,
      kept: 200,
    },
    mostAsked: {
      resultChars: 400_000,
      foundLines: 3_000,
      shownProblems: 500,
      foundShown: 50,
      shotsPerCall: 10,
    },
    namedIds: 5,
    resultChars: 20_000,
    scriptLimits: { ms: 20_000, memory: 64 * 1024 * 1024, stack: 1024 * 1024, logs: 50 },
    shotsPerCall: 4,
    shownProblems: 10,
    slidesPerSheet: 25,
  })
})
