import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom
const estimate = doom.measureWith({})

function agent() {
  const decks = memoryDecks(start)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  const call = async (args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool("airdesign_execute", args, session, host)
    return { ok: result.ok, fields: result.fields as Record<string, unknown> }
  }
  const made = async () => (await call({ script: "createDeck()" })).fields as { deck: string }
  return { decks, call, made }
}

const operations = (note: unknown) => [...String(note).matchAll(/Operation (\d{1,7}) \(/gu)].map((m) => Number(m[1]))

describe("a refused script names every fault it has in one answer", () => {
  it("lists each later refused operation after the first, and lands nothing", async () => {
    const by = agent()
    const { deck } = await by.made()
    const before = by.decks.decks.get(deck as never)!.rev
    const answer = await by.call({
      deck,
      script: [
        `const s = insert({ kind: "slide" })`,
        `insert({ parent: s, kind: "text", text: "fine" })`,
        `insert({ parent: s, kind: "text", fill: "accent9" })`,
        `insert({ parent: s, kind: "text", text: "also fine" })`,
        `insert({ parent: s, kind: "shape", shape: "rect", colour: "red" })`,
        `insert({ parent: s, kind: "text", fill: "accent8" })`,
      ].join("\n"),
    })
    expect(answer.ok).toBe(false)
    expect(answer.fields).toMatchObject({ refusal: "field", op: 3, verb: "insert", line: 3 })
    expect(String(answer.fields.note)).toMatch(/^Nothing landed\. Operation 3 \(insert\) at line 3: /u)
    expect(operations(answer.fields.note)).toEqual([3, 5, 6])
    expect(by.decks.decks.get(deck as never)!.rev).toBe(before)
  })

  it("does not blame operations that only lean on a refused one's result", async () => {
    const by = agent()
    const { deck } = await by.made()
    const answer = await by.call({
      deck,
      script: [
        `const s = insert({ kind: "slide" })`,
        `const card = insert({ parent: s, kind: "frame", fill: "accent9", box: { x: 10, y: 10, w: 200, h: 100 } })`,
        `insert({ parent: card, kind: "text", text: "inside" })`,
        `insert({ parent: s, kind: "text", text: card.id + " label", box: { x: card.w * 2, y: 0, w: 100, h: 40 } })`,
        `for (const child of get({ target: card }).children) update({ target: child, text: "x" })`,
        `insert({ parent: s, kind: "text", fill: "accent8" })`,
      ].join("\n"),
    })
    expect(answer.ok).toBe(false)
    expect(operations(answer.fields.note)).toEqual([2, 6])
  })

  it("names a misspelt function the script reaches after a refusal", async () => {
    const by = agent()
    const { deck } = await by.made()
    const answer = await by.call({
      deck,
      script: `const s = insert({ kind: "slide" })\ninsert({ parent: s, kind: "text", fill: "accent9" })\nburst(s)`,
    })
    expect(answer.ok).toBe(false)
    expect(String(answer.fields.note)).toMatch(/Operation 2 \(insert\) at line 2: .*ReferenceError.*burst.*line 3/su)
  })

  it("lands on the one resend that fixes every listed fault", async () => {
    const by = agent()
    const { deck } = await by.made()
    const script = (a: string, b: string) =>
      `const s = insert({ kind: "slide" })\ninsert({ parent: s, kind: "text", text: "A", fill: "${a}" })\ninsert({ parent: s, kind: "text", text: "B", fill: "${b}" })`
    const refused = await by.call({ deck, script: script("accent9", "accent8") })
    expect(operations(refused.fields.note)).toEqual([2, 3])
    const resent = await by.call({ deck, script: script("accent1", "accent2") })
    expect(resent.ok, JSON.stringify(resent.fields)).toBe(true)
  })

  it("names a fault repeated on several operations once, with every operation number", async () => {
    const by = agent()
    const { deck } = await by.made()
    const answer = await by.call({
      deck,
      script: [
        `const s = insert({ kind: "slide" })`,
        `for (const word of ["A", "B", "C"]) insert({ parent: s, kind: "text", text: word, fill: "accent9" })`,
        `insert({ parent: s, kind: "shape", shape: "rect", colour: "red" })`,
      ].join("\n"),
    })
    expect(String(answer.fields.note)).toMatch(
      /Operations 3 and 4 \(insert\): the same fault\. Operation 5 \(insert\): /u,
    )
  })

  it("keeps a caught refusal working as before", async () => {
    const by = agent()
    const { deck } = await by.made()
    const answer = await by.call({
      deck,
      script: `const s = insert({ kind: "slide" }); try { insert({ parent: s, kind: "text", fill: "accent9" }) } catch (e) {}; s`,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  })

  it("tells an agent that an empty balloon needs words, not a box of 0 x 0 px", async () => {
    const by = agent()
    const { deck } = await by.made()
    const answer = await by.call({
      deck,
      script: `const s = insert({ kind: "slide" })\ninsert({ parent: s, kind: "block", block: "balloon", text: "", box: { x: 40, y: 40, w: 300, h: 160 } })`,
    })
    expect(answer.ok).toBe(false)
    expect(String(answer.fields.note)).not.toContain("0 x 0")
    expect(String(answer.fields.note)).toContain("balloon: the text is empty")
  })
})
