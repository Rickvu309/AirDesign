import { describe, expect, it } from "vitest"

import { score } from "./testing/score.js"
import { architectureScenarios, diagramRow, problemsOf } from "./testing/suite-architecture.js"

describe("the architecture eval scenarios", () => {
  for (const scenario of architectureScenarios)
    for (const theme of ["technical", "midnight"])
      it(`${scenario.id} lands on ${theme} with no layout, theme or icon problems`, async () => {
        const row = diagramRow({ ...scenario, theme })
        const drawn = await score(row.task, row.reference)
        expect(drawn.answers).toEqual([{ name: "airdesign_execute", outcome: "ok" }])
        expect(problemsOf(drawn.deck)).toEqual([])
        expect(scenario.landed(drawn.deck)).toBe(true)
      })
})
