import { airaScreenshotCap } from "@airdesign/catalog"

export const resultChars = 20_000
export const shotsPerCall = 4
export const exportsPerCall = 3
export const slidesPerSheet = 25
export const foundLines = 400
export const shownProblems = 10
export const namedIds = 5
export const imagesPerCall = 10
export const laidAheadChars = 2_000_000
export const callDrawing = { stretchMs: 1_000, callMs: 20_000 } as const
export const callHelping = { stretchMs: 1_000, callMs: 5_000 } as const
export const deckPage = 50
export const foundShown = 5
export const foundBytes = 4_000
export const mostAsked = {
  resultChars: 400_000,
  foundLines: 3_000,
  shownProblems: 500,
  foundShown: 50,
  shotsPerCall: airaScreenshotCap,
} as const
export const layoutChecked = {
  texts: 1_000,
  chars: 20_000,
  connectors: 500,
  limit: 6_000_000,
  labels: 9_000_000,
  turn: 300,
  stepsPerLayer: 20_000,
  stepsPerLine: 40,
  kept: 200,
} as const

export const scriptLimits = {
  ms: 20_000,
  memory: 64 * 1024 * 1024,
  stack: 1024 * 1024,
  logs: 50,
} as const
