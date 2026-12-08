import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "../index.js"
import { memoryDecks } from "../testing/memory-decks.js"

function agent() {
  const theme = styles.find((style) => style.id === "consulting")!.theme
  const decks = memoryDecks(() => doom.doomFromTree({ theme, slides: [{ children: [] }] }).doom)
  const host: DeckHost = {
    ...decks,
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
  }
  let calls = 0
  const session: Session = { agent: "findings", mint: () => `m${String(calls)}` }
  return async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const { fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return fields as Record<string, any>
  }
}

describe("findings on a block before it is placed", () => {
  it("refuses what insert refuses for the same block and box: a box under the block's least size, or an icon that does not exist", async () => {
    const run = agent()
    const { deck, slides } = await run("createDeck()")
    for (const asked of [
      `{ kind: "block", block: "rag-pipeline", box: { x: 0, y: 0, w: 300, h: 200 } }`,
      `{ kind: "block", block: "icon-grid", items: [{ label: "Fast", icon: "no-such-icon" }, { label: "Safe", icon: "shield" }, { label: "Open", icon: "unlock" }] }`,
    ]) {
      const placing = await run(`insert({ parent: "${String(slides[0])}", ...${asked} })`, deck)
      expect(placing).toMatchObject({ ok: false })
      const tried = await run(`findings(${asked})`, deck)
      expect(tried.result).toMatchObject({ clean: false, findings: [], refuses: { field: placing.field } })
    }
  })
})
