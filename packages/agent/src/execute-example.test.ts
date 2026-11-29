import fs from "node:fs"
import path from "node:path"

import * as doom from "@airdesign/doom"
import { problemRules } from "@airdesign/taste"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { worded } from "./problem-words.js"
import { memoryDecks } from "./testing/memory-decks.js"

const estimate = doom.measureWith({})
const guide = fs.readFileSync(path.resolve(import.meta.dirname, "execute/SKILL.md"), "utf8")
const example = /```js\n([\s\S]*?)```/.exec(guide)![1]!

it.each(["consulting", "editorial", "midnight", "neutral", "technical"])(
  "runs the execute guide's example cleanly in %s",
  async (style) => {
    const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
    const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
    let calls = 0
    const session: Session = { agent: "aira", mint: () => `m${String((calls += 1))}` }
    const made = (await callTool("airdesign_execute", { script: `createDeck({ style: "${style}" })` }, session, host))
      .fields as { deck: string }
    const drawn = await callTool(
      "airdesign_execute",
      { script: example.replace("screenshot({ target: s })\n", ""), deck: made.deck },
      session,
      host,
    )
    expect(drawn.ok, JSON.stringify(drawn.fields).slice(0, 400)).toBe(true)
    const fold = decks.decks.get(made.deck as never)!
    const slide = doom.slidesOf(fold).at(-1)!.id
    const problems = worded(fold, doom.layoutProblems(fold, [slide], estimate, problemRules)).map((p) => p.note)
    expect(problems).toEqual([])
  },
)
