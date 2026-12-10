import * as doom from "@airdesign/doom"
import { style } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

it("lets an agent size a block it unlinked like any frame, below the block's old minimum", async () => {
  const host = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  let calls = 0
  const session: Session = { agent: "unlink", mint: () => `u-${String(++calls)}` }
  const execute = (script: string, deck?: unknown) => {
    session.once = `call-${String(++calls)}`
    return callTool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }, session, host)
  }
  const saved = () => [...host.decks.values()][0]!
  const { deck } = (await execute('createDeck({ style: "consulting" })')).fields
  const id = (await execute('insert({ kind: "block", block: "column", parent: get().slides[0] })', deck)).fields
    .result as doom.NodeId
  const least = doom.propOf(saved().nodes.get(id), "sizing")!.minH!
  const inner = doom.childrenOf(saved(), id)[0]!.id
  await execute(`update({ target: "${inner}", name: "Plain part" })`, deck)
  expect(doom.propOf(saved().nodes.get(id), "origin")).toBeUndefined()
  const shorter = await execute(`update({ target: "${id}", box: { h: ${String(least - 100)} } })`, deck)
  expect(shorter.fields).toMatchObject({ ok: true })
  expect(doom.propOf(saved().nodes.get(id), "box")?.h).toBe(least - 100)
})
