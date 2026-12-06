import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>

async function deckWithBar() {
  const host = {
    ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Cover", children: [] }] }).doom),
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
  }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  const call = (op: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    return callTool(names[op] ?? op, args, session, host)
  }
  const { deck } = (await call("execute", { script: "createDeck()" })).fields as { deck: string }
  const made = await call("execute", {
    deck,
    script: `const s = insert({ kind: "slide" })
const bar = insert({ parent: s, kind: "block", block: "bar", rows: [["A", 3], ["B", 2], ["C", 1]], focus: "A" })
;[bar, get({ target: bar }).children[0]]`,
  })
  const [bar, inside] = made.fields.result as [string, string]
  const note = async (script: string) => {
    const answer = (await call("execute", { deck, script })).fields
    return `${String(answer.note)} ${JSON.stringify(answer)}`
  }
  return { bar, inside, note }
}

describe("errors a weak model can fix from the note alone", () => {
  it("explains that a line starting with [ continues the line above", async () => {
    const { note } = await deckWithBar()
    expect(await note(`const n = get()\n[n.slides.length]`)).toContain("end the line above with a semicolon")
  })

  it("says each script starts fresh when it names a value from an earlier call", async () => {
    const { note } = await deckWithBar()
    expect(await note(`slideFromBefore.id`)).toContain("Each script starts fresh")
  })

  it("names the block that owns a layer sent props", async () => {
    const { bar, inside, note } = await deckWithBar()
    expect(await note(`update({ target: "${inside}", props: { focus: "B" } })`)).toContain(
      `is a layer inside the bar block ${bar}: send props to ${bar}`,
    )
  })

  it("shows the props form when a block property is sent at the top level", async () => {
    const { bar, note } = await deckWithBar()
    expect(await note(`update({ target: "${bar}", focus: "B" })`)).toContain(
      `is a bar block: set focus inside props, as update({ target: "${bar}", props: { focus } })`,
    )
  })
})
