import { describe, expect, it } from "vitest"
import { statusOf, type DeckStatus, type Reach } from "./doom-status.js"

const reaches: readonly Reach[] = ["reached", "offline", "failing", "blocked"]
const asides = [
  [],
  [{ refused: "stale" }],
  [{ refused: "limit" }],
  [{ refused: "stale" }, { refused: "limit" }],
] as const
const lasts: readonly DeckStatus[] = [
  { kind: "saved" },
  { kind: "saving" },
  { kind: "offline" },
  { kind: "set-aside", edits: 1, tooLarge: false },
  { kind: "set-aside", edits: 2, tooLarge: true },
]

describe("a deck's status from what it holds", () => {
  it("is saved only with nothing unsent and nothing set aside, for every combination", () => {
    for (const unsent of [0, 1, 3])
      for (const reach of reaches)
        for (const kept of [true, false])
          for (const aside of asides)
            for (const last of lasts) {
              const status = statusOf({ unsent, reach, kept, aside }, last)
              const tooLarge = aside.some((notice) => notice.refused === "limit")
              if (aside.length > 0) {
                expect(status).toEqual({ kind: "set-aside", edits: aside.length, tooLarge })
                if (last.kind === "set-aside" && last.edits === aside.length && last.tooLarge === tooLarge)
                  expect(status).toBe(last)
              } else if (unsent === 0) expect(status).toEqual({ kind: "saved" })
              else if (!kept) expect(status).toEqual({ kind: "storage-failed" })
              else expect(status).toEqual({ kind: reach === "reached" ? "saving" : reach })
              expect(statusOf({ unsent, reach, kept, aside }, status)).toBe(status)
            }
  })
})
