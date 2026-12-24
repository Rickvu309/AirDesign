import * as doom from "@airdesign/doom"
import { style, variablesOf } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { inkBelow } from "./testing/diagram-drawing.js"
import { score } from "./testing/score.js"
import { architectureScenarios, diagramRow, problemsOf } from "./testing/suite-architecture.js"

const side = 0.85
const area = 0.33

describe("the architecture eval scenarios", () => {
  for (const scenario of architectureScenarios)
    for (const theme of ["technical", "midnight"])
      it(`${scenario.id} lands on ${theme} with no layout, theme or icon problems, centred in the body`, async () => {
        const row = diagramRow({ ...scenario, theme })
        const drawn = await score(row.task, row.reference)
        expect(drawn.answers).toEqual([{ name: "airdesign_execute", outcome: "ok" }])
        expect(problemsOf(drawn.deck)).toEqual([])
        expect(scenario.landed(drawn.deck)).toBe(true)
        const v = variablesOf(style(theme)!.theme, { w: 1920, h: 1080, product: "deck" })
        const body = {
          x: Number(v["layout.margin.side"]),
          y: Number(v["layout.region.body.y"]),
          w: Number(v["layout.region.body.w"]),
          h: Number(v["layout.region.body.h"]),
        }
        const ink = inkBelow(drawn.deck, doom.slidesOf(drawn.deck)[0]!.id, body.y)
        expect(Math.abs(ink.x + ink.w / 2 - (body.x + body.w / 2)), "centred across").toBeLessThanOrEqual(4)
        expect(Math.abs(ink.y + ink.h / 2 - (body.y + body.h / 2)), "centred down").toBeLessThanOrEqual(4)
        expect(Math.max(ink.w / body.w, ink.h / body.h), "fills the body along one side").toBeGreaterThanOrEqual(side)
        expect((ink.w * ink.h) / (body.w * body.h), "covers a third of the body").toBeGreaterThanOrEqual(area)
      })
})
