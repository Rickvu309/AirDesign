import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const slides = [{ name: "Growth", children: [] }]

it("scales the layers and line ends of a group an agent resizes, and moves them with it when only its place changes", async () => {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides }).doom)
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((calls += 1))}` }
  const run = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const args = { ...(deck === undefined ? {} : { deck }), script }
    return (await callTool("airdesign_execute", args, session, decks)).fields
  }
  const { deck } = (await run("createDeck()")) as { deck: string }
  const made = await run(
    `const s = get().slides[0]
const a = insert({ parent: s, kind: "shape", box: { x: 100, y: 100, w: 100, h: 100 } })
const b = insert({ parent: s, kind: "shape", box: { x: 300, y: 200, w: 100, h: 100 } })
const l = insert({ parent: s, kind: "line", from: { x: 200, y: 150 }, to: { x: 300, y: 250 } })
const g = group({ targets: [a, b, l] })
const at = (id) => { const { x, y, w, h } = get({ target: id }).box; return [x, y, w, h] }
update({ target: g, box: { w: 600, h: 100 } })
const scaled = [g, a, b].map(at)
const line = get({ target: l }).layers
update({ target: g, box: { x: 500 } })
;({ scaled, line, moved: [g, a, b].map(at) })`,
    deck,
  )
  expect(made, JSON.stringify(made)).toMatchObject({
    ok: true,
    result: {
      scaled: [
        [100, 100, 600, 100],
        [0, 0, 200, 50],
        [400, 50, 200, 50],
      ],
      line: expect.stringContaining("from=200,25 to=400,75"),
      moved: [
        [500, 100, 600, 100],
        [0, 0, 200, 50],
        [400, 50, 200, 50],
      ],
    },
  })
})
