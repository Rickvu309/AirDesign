import * as doom from "@airdesign/doom"
import { startRules, styles } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Noted = readonly { readonly code: string; readonly node: string; readonly note: string }[]

const upright = { rotation: 0, flipH: false, flipV: false } as const
const starter = (role: "title" | "subtitle", y: number, h: number) => ({
  type: "shape" as const,
  name: startRules[role].name,
  props: {
    role,
    box: { x: 120, y, w: 1680, h, ...upright },
    text: { ...doom.textFromMarkdown(startRules[role].chars, role === "title" ? "display" : "body") },
  },
})
const started = () =>
  doom.doomFromTree({
    theme: styles.find(({ id }) => id === "consulting")!.theme,
    slides: [{ children: [starter("title", 445, 95), starter("subtitle", 572, 135)] }],
  }).doom

const begin = `const s = get().slides[0]; const [title, subtitle] = get({ target: s }).children
update({ target: title, text: "Three exhibits back the pilot", box: { x: 120, y: 60, w: 1680, h: 70 } })
insert({ parent: s, kind: "block", block: "list", box: { x: 120, y: 500, w: 820 } })`

async function run(script: string) {
  const decks = memoryDecks(started)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }) }
  const session: Session = { agent: "starter", mint: () => "m", once: "make" }
  const { deck } = (await callTool("airdesign_execute", { script: "createDeck()" }, session, host)).fields as {
    deck: string
  }
  session.once = "fill"
  const answer = await callTool("airdesign_execute", { deck, script }, session, host)
  expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
  return answer.fields as { readonly result: { readonly findings: Noted }; readonly problems?: Noted }
}

it("tells an agent whose list lands on a new slide's starter subtitle to write it or remove it", async () => {
  const { problems = [] } = await run(begin)
  const overlap = problems.find(({ code }) => code === "overlap")
  expect(overlap?.note).toContain('"Subtitle" is a new slide\'s starter text')
  expect(overlap?.note).toContain("write its real words, or remove it if the slide needs none")
})

it("finds a starter subtitle nothing overlaps, and none once it is removed or written", async () => {
  const placeholders = async (last: string) =>
    (await run(`${begin.split("\n").slice(0, 2).join("\n")}\n${last}\nfindings({ target: s })`)).result.findings.filter(
      ({ code }) => code === "placeholder",
    )
  expect(await placeholders("")).toEqual([
    expect.objectContaining({ note: expect.stringContaining('"Subtitle" is a new slide\'s starter text') }),
  ])
  expect(await placeholders("remove({ target: subtitle })")).toEqual([])
  expect(await placeholders('update({ target: subtitle, text: "Pilot stores, W1 to W8" })')).toEqual([])
})
