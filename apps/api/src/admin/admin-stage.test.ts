import { expect, it } from "vitest"

import { stageOf } from "./admin-stage.js"

const now = Date.UTC(2026, 10, 11, 12)
const ago = (days: number, more = 0) => new Date(now - days * 86_400_000 - more)

it.each([
  ["signed up under a day ago, no deck yet", ago(1, -1), ago(1, -1), false, "new"],
  ["signed up a day ago, no deck yet", ago(1), ago(1), false, "never-started"],
  ["signed up a year ago, never a deck", ago(365), ago(365), false, "never-started"],
  ["signed up before dates were kept, never a deck", null, null, false, "never-started"],
  ["made a deck, signed up under 7 days ago", ago(7, -1), ago(0), true, "new"],
  ["made a deck, signed up 7 days ago", ago(7), ago(0), true, "active"],
  ["made a deck, signed up before dates were kept", null, ago(0), true, "active"],
  ["last here under 14 days ago", ago(60), ago(14, -1), true, "active"],
  ["last here 14 days ago", ago(60), ago(14), true, "quiet"],
] as const)("calls someone who %s the right stage", (_, signedUp, lastActive, madeDeck, stage) => {
  expect(stageOf({ now, signedUp, lastActive, madeDeck })).toBe(stage)
})
