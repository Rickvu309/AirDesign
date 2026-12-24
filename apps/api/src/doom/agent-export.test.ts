import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it, vi } from "vitest"

import { deckExporter } from "./agent-export.js"

it("refuses a PPTX of a page before drawing anything, and names what a page exports as", async () => {
  const { doom: fold, slides } = doom.doomFromTree({
    theme: testTheme,
    size: { w: 1080, h: 1080, product: "page" },
    slides: [{ children: [] }],
  })
  const exportDeck = vi.fn()
  const exporter = deckExporter({ pictures: { exportDeck } } as never)
  expect(await exporter("page" as never, fold, { format: "pptx", slides })).toEqual({
    ok: false,
    note: "No pptx export: a page exports as PDF or PNG.",
  })
  expect(exportDeck).not.toHaveBeenCalled()
})
