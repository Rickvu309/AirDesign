import { expect, it } from "vitest"
import { oldDecksBox } from "./old-decks.js"

it("passes gap-analysis, whose saved value labels from before they named their series follow a data change", () => {
  expect(oldDecksBox("gap-analysis")).toMatchObject({ box: "Old decks", status: "PASS" })
}, 60_000)
