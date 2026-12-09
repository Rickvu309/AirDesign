import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks, started } from "./testing/memory-decks.js"

function agent() {
  const decks = memoryDecks(started)
  const estimate = doom.measureWith({})
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "slip", mint: () => `minted${String(calls)}` }
  const execute = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return answer.fields as Record<string, unknown>
  }
  return { execute }
}

async function noteOf(script: string): Promise<unknown> {
  const { execute } = agent()
  const deck = (await execute("createDeck()")).deck as string
  const answer = await execute(script, deck)
  expect(answer.ok).toBe(false)
  return answer.note
}

describe("a script slip the trial transcripts show", () => {
  it("names the line that starts with a parenthesis and joins the line above", async () => {
    expect(await noteOf("const d = get()\n({ slides: d.slides, problems: d.problems })")).toBe(
      'Nothing landed. Line 2 starts with "(", so JavaScript reads it as a call on line 1. End line 1 with a semicolon.',
    )
    expect(await noteOf("screenshot({ target: get().slides[0] })\n({ slides: get().slides })")).toBe(
      'Nothing landed. Line 2 starts with "(", so JavaScript reads it as a call on line 1. End line 1 with a semicolon.',
    )
  })

  it("names the line that starts with a bracket and joins the line above", async () => {
    expect(await noteOf("const d = get()\n[d.slides.length, d.problems]")).toBe(
      'Nothing landed. Line 2 starts with "[", so JavaScript reads it as an index into line 1. End line 1 with a semicolon.',
    )
  })

  it("blames no semicolon when the line above cannot end a statement", async () => {
    for (const script of [
      "for (const s of get().slides) {\n  (s.nope.x)\n}\n1",
      "const a = [\n  1,\n  (get().nope.x),\n]\na",
      "const f = () =>\n  (get().nope.x)\nf()",
      "const n = 1 +\n  (get().nope.x)\nn",
      "const v = [1].concat(\n  (get().nope.x)\n)\nv",
      "const t = `one\n(${get().nope.x})`\nt",
      "const d = get(); // read\n(d.nope.x)",
      "const d = get()\nif (d)\n  (d.nope.x)\n1",
    ])
      expect(await noteOf(script)).toMatch(
        /^Nothing landed\. The script threw TypeError: cannot read property 'x' of undefined at line \d+: /,
      )
  })

  it("says a script returns its last line, not with return", async () => {
    expect(await noteOf("const d = get()\nreturn d")).toBe(
      "Nothing landed. Line 2 uses return, which works only inside a function. Make the value you want the script's last line, without return.",
    )
  })

  it("quotes the line of any other error", async () => {
    expect(await noteOf("const g = get()\ng.nodes.map((n) => n.id)")).toBe(
      "Nothing landed. The script threw TypeError: cannot read property 'map' of undefined at line 2: g.nodes.map((n) => n.id)",
    )
  })
})
