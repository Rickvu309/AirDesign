import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { exampleAccent } from "./example-art.js"
import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks, type MemoryDecks } from "./testing/memory-decks.js"

const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom
const estimate = doom.measureWith({})

type Fields = Record<string, any>

function agent(decks: MemoryDecks = memoryDecks(start), id = "claude") {
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let minted = 0
  let calls = 0
  const session: Session = { agent: id, mint: () => `minted${String((minted += 1))}` }
  const call = async (name: string, args: unknown) => {
    session.once = `${id}-call${String((calls += 1))}`
    const answer = await callTool(`airdesign_${name}`, args, session, host)
    return { ok: answer.ok, fields: answer.fields as Fields }
  }
  const fold = (deck: string) => decks.decks.get(deck as never)!
  return { decks, call, fold }
}

const texts = (fold: doom.Doom) =>
  doom
    .slidesOf(fold)
    .flatMap((slide) => doom.childrenOf(fold, slide.id))
    .flatMap((node) => doom.propOf(fold.nodes.get(node.id), "text")?.chars ?? [])

describe("a script that makes a deck and then reads it", () => {
  it("makes the deck once and reads its variables in the same call", async () => {
    const by = agent()
    const answer = await by.call("execute", {
      script: `const deck = createDeck({ name: "Global buyout value 2022", style: "neutral" });
print(JSON.stringify(deck));
const v = variables({});
print(JSON.stringify({m: v["layout.margin.side"], size: v.sizes}));
deck;`,
      summary: "Create deck and read layout variables",
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields).toMatchObject({ name: "Global buyout value 2022", slides: [expect.any(String)] })
    expect(answer.fields.logs).toHaveLength(2)
    expect(JSON.parse(answer.fields.logs[1]).m).toEqual(expect.any(Number))
    expect([...by.decks.decks.keys()]).toEqual([answer.fields.deck])
  })

  it("lands a later variables edit under a run that undo takes back", async () => {
    const by = agent()
    const answer = await by.call("execute", {
      script: `const d = createDeck({ name: "Five phases of work", style: "consulting" })
const v = variables({ colors: { accent1: "${exampleAccent}" } })
;({ d, colors: v.colors })`,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const { deck, runId } = answer.fields
    expect(runId).toEqual(expect.any(String))
    const undone = await by.call("undo_run", { deck, runId })
    expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
  })

  it("names the deck it made when the rest of the script is refused", async () => {
    const by = agent()
    const answer = await by.call("execute", {
      script: `createDeck({ name: "Half done" })
const v = variables({})
update({ target: "nowhere", text: "x" })`,
    })
    expect(answer.ok).toBe(false)
    const [made] = [...by.decks.decks.keys()]
    expect(answer.fields.deck).toBe(made)
    expect(answer.fields.note).toContain(made)
  })

  it("keeps refusing when an account operation ran before the deck was needed", async () => {
    const by = agent()
    const answer = await by.call("execute", {
      script: `templates({})
createDeck({ name: "Shared" })
variables({})`,
    })
    expect(answer.fields).toMatchObject({ ok: false, refusal: "field" })
    expect(by.decks.decks.size).toBe(0)
  })
})

describe("a runId that names no run on the deck", () => {
  async function made(by: ReturnType<typeof agent>) {
    const answer = await by.call("execute", { script: 'createDeck({ name: "How a toilet cistern refills" })' })
    return answer.fields as { deck: string; slides: string[] }
  }

  it("starts a new run for the edit, says so, and undo of that run takes back only the edit", async () => {
    const by = agent()
    const { deck, slides } = await made(by)
    const before = texts(by.fold(deck))
    const answer = await by.call("execute", {
      deck,
      runId: "run-cistern-1",
      script: `insert({ parent: "${slides[0]}", kind: "text", text: "Float valve", box: { x: 160, y: 300, w: 600, h: 80 } })`,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields.runId).not.toBe("run-cistern-1")
    expect(answer.fields.note).toContain("run-cistern-1")
    expect(by.fold(deck).runs.has("run-cistern-1")).toBe(false)
    expect(texts(by.fold(deck))).toContain("Float valve")
    const undone = await by.call("undo_run", { deck, runId: answer.fields.runId })
    expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
    expect(texts(by.fold(deck))).toEqual(before)
  })

  it("does not hand a made-up runId back from a read", async () => {
    const by = agent()
    const { deck } = await made(by)
    const answer = await by.call("execute", { deck, runId: "cistern-refill-1", script: "get().slides" })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields).not.toHaveProperty("runId")
    expect(answer.fields.note).not.toContain("Send runId")
  })

  it("starts a new run on the deck named when the runId came from another deck", async () => {
    const by = agent()
    const first = await made(by)
    const second = await made(by)
    const a = await by.call("execute", {
      deck: first.deck,
      script: `insert({ parent: "${first.slides[0]}", kind: "text", text: "On A", box: { x: 160, y: 300, w: 600, h: 80 } })`,
    })
    const b = await by.call("execute", {
      deck: second.deck,
      runId: a.fields.runId,
      script: `insert({ parent: "${second.slides[0]}", kind: "text", text: "On B", box: { x: 160, y: 300, w: 600, h: 80 } })`,
    })
    expect(b.ok, JSON.stringify(b.fields)).toBe(true)
    expect(b.fields.runId).not.toBe(a.fields.runId)
    expect(texts(by.fold(first.deck))).not.toContain("On B")
    expect(by.fold(first.deck).runs.get(a.fields.runId)?.phase).toBe("running")
  })

  it("still refuses another agent's run and an agent's own stopped run", async () => {
    const by = agent()
    const other = agent(by.decks, "codex")
    const { deck, slides } = await made(by)
    const line = `insert({ parent: "${slides[0]}", kind: "text", text: "Late", box: { x: 160, y: 300, w: 600, h: 80 } })`
    const mine = await by.call("execute", { deck, script: line })
    const intruded = await other.call("execute", { deck, runId: mine.fields.runId, script: line })
    expect(intruded.fields).toMatchObject({ ok: false, refusal: "run-fenced" })
    await by.call("stop_run", { deck, runId: mine.fields.runId })
    const late = await by.call("execute", { deck, runId: mine.fields.runId, script: line })
    expect(late.fields).toMatchObject({ ok: false, refusal: "run-fenced" })
  })
})
