import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool, type Answer, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>

it("tells an agent the paragraphs a text holds and the most it may hold, and lands a text at the limit", async () => {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ name: "One", children: [] }] }).doom)
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((calls += 1))}` }
  const call = async (args: Record<string, unknown>) => {
    session.once = `call${String((calls += 1))}`
    return (await callTool(names.execute!, args, session, decks)) as Answer & { fields: Record<string, any> }
  }
  const made = await call({ script: "createDeck()" })
  const { deck, slides } = made.fields as { deck: string; slides: string[] }
  const lines = (count: number) =>
    JSON.stringify(Array.from({ length: count }, (_, at) => `Line ${String(at)}`).join("\n"))
  const inserted = (count: number) =>
    call({
      deck,
      script: `insert({ parent: "${slides[0]!}", kind: "text", text: ${lines(count)}, box: { x: 100, y: 100, w: 600, h: 80 } })`,
    })
  expect((await inserted(doom.limits.paragraphs)).ok).toBe(true)
  const refused = await inserted(doom.limits.paragraphs + 1)
  expect(refused.ok).toBe(false)
  expect(JSON.stringify(refused.fields)).toContain(
    `A text of at most ${String(doom.limits.paragraphs)} paragraphs; this one has ${String(doom.limits.paragraphs + 1)}. Split it across text layers.`,
  )
})
