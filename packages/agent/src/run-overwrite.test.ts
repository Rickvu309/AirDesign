import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type Answer, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>

const blank = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "One", children: [] }] }).doom

function agentOn(host: DeckHost, id: string, tag = id) {
  let calls = 0
  const session: Session = { agent: id, mint: () => `${tag}-${String((calls += 1))}` }
  return (op: string, args: unknown): Promise<Answer> => {
    session.once = `${tag}-call${String((calls += 1))}`
    return callTool(names[op] ?? op, args, session, host)
  }
}

type Call = ReturnType<typeof agentOn>

async function shared() {
  const decks = memoryDecks(blank)
  const first = agentOn(decks, "claude", "first")
  const second = agentOn(decks, "claude", "second")
  const other = agentOn(decks, "codex", "other")
  const made = (await first("execute", { script: "createDeck()" })).fields as { deck: string; slides: string[] }
  const { deck } = made
  const inserted = await first("execute", {
    deck,
    script: `insert({ parent: "${made.slides[0]!}", kind: "text", name: "Lead", text: "Original", box: { x: 160, y: 200, w: 800, h: 80 } })`,
  })
  const lead = inserted.fields.result as doom.NodeId
  const now = () => decks.decks.get(deck as never)!
  const layer = () => now().nodes.get(lead)
  const update = (by: Call, fields: string, runId?: string) =>
    by("execute", {
      deck,
      script: `update({ target: "${lead}", ${fields} })`,
      ...(runId === undefined ? {} : { runId }),
    })
  const run = async (by: Call) => (await update(by, "opacity: 0.9")).fields.runId as string
  return { decks, deck, slide: made.slides[0]!, lead, first, second, other, now, layer, update, run }
}

const words = (node: doom.Node | undefined) => doom.propOf(node, "text")?.chars

describe("two agent runs that write one property", () => {
  it.each([
    ["another agent", "other"],
    ["another session of the same agent", "second"],
  ] as const)("refuses a run's write over words %s changed after the run started", async (_who, which) => {
    const by = await shared()
    const runId = await by.run(by.first)
    expect((await by.update(by[which], `text: "Theirs"`)).ok).toBe(true)
    const before = by.now()

    const refused = await by.update(by.first, `text: "Mine"`, runId)

    expect(refused.fields).toMatchObject({ ok: false, refusal: "stale", node: by.lead, prop: "text" })
    expect(refused.fields.note).toContain("Another run changed this property after your run started")
    expect(refused.fields.note).toContain("without runId")
    expect(by.now()).toBe(before)
    expect(words(by.layer())).toBe("Theirs")
  })

  it("lands the write once the agent reads the layer again and sends it without runId, as the refusal says", async () => {
    const by = await shared()
    const runId = await by.run(by.first)
    await by.update(by.other, `text: "Theirs"`)
    expect((await by.update(by.first, `text: "Mine"`, runId)).ok).toBe(false)

    const read = await by.first("execute", { deck: by.deck, script: `get({ target: "${by.lead}" })` })
    expect(JSON.stringify(read.fields.result)).toContain("Theirs")
    const landed = await by.update(by.first, `text: "Mine"`)
    expect(landed.ok, String(landed.fields.note)).toBe(true)
    const again = await by.update(by.first, `text: "Mine again"`, landed.fields.runId as string)
    expect(again.ok, String(again.fields.note)).toBe(true)
    expect(words(by.layer())).toBe("Mine again")
  })

  it("refuses a box another run moved and lands a property it left alone", async () => {
    const by = await shared()
    const runId = await by.run(by.first)
    await by.update(by.other, "box: { x: 400 }")
    expect((await by.update(by.first, "box: { x: 200 }", runId)).fields).toMatchObject({
      refusal: "stale",
      prop: "box",
    })
    expect(doom.propOf(by.layer(), "box")?.x).toBe(400)
    expect((await by.update(by.first, `text: "Mine"`, runId)).ok).toBe(true)
    expect(words(by.layer())).toBe("Mine")
  })

  it("lands a run's write over its own change and over a change made before it started", async () => {
    const by = await shared()
    await by.update(by.other, `text: "Earlier"`)
    const runId = await by.run(by.first)
    for (const text of ["One", "Two"]) expect((await by.update(by.first, `text: "${text}"`, runId)).ok).toBe(true)
    expect(words(by.layer())).toBe("Two")
  })

  it.each([
    ["words", `text: "Theirs"`, `text: "Mine"`, "text"],
    ["a box", "box: { x: 400 }", "box: { x: 200 }", "box"],
  ])("refuses %s another run saved while the call ran", async (_what, theirs, mine, prop) => {
    const by = await shared()
    let between: (() => Promise<unknown>) | undefined = () => by.update(by.other, theirs)
    const held: DeckHost = {
      ...by.decks,
      edit: async (deck, edit) => {
        const run = between
        between = undefined
        await run?.()
        return by.decks.edit(deck, edit)
      },
    }
    const late = agentOn(held, "claude", "late")

    const refused = await by.update(late, mine)

    expect(refused.fields).toMatchObject({ ok: false, refusal: "stale", node: by.lead, prop })
    expect(words(by.layer())).toBe(prop === "text" ? "Theirs" : "Original")
    expect(doom.propOf(by.layer(), "box")?.x).toBe(prop === "box" ? 400 : 160)
  })

  it("lets an agent that sends no runId rewrite and undo its own earlier calls", async () => {
    const by = await shared()
    const calls: Answer[] = []
    for (const text of ["One", "Two", "Three"]) calls.push(await by.update(by.first, `text: "${text}"`))
    expect(calls.map((call) => call.ok)).toEqual([true, true, true])
    for (const [call, left] of [
      [calls[2]!, "Two"],
      [calls[1]!, "One"],
    ] as const) {
      const undone = await by.first("undo_run", { deck: by.deck, runId: call.fields.runId })
      expect(undone.ok, String(undone.fields.note)).toBe(true)
      expect(words(by.layer())).toBe(left)
    }
  })

  it("lets a run set a deck variable that layers another run made later follow, and refuses the variable that run set", async () => {
    const by = await shared()
    const set = (call: Call, name: string, value: number, runId?: string) =>
      call("execute", {
        deck: by.deck,
        script: `variables({ values: { ${JSON.stringify(name)}: ${String(value)} } }).values`,
        ...(runId === undefined ? {} : { runId }),
      })
    const runId = await by.run(by.first)
    const made = await by.other("execute", {
      deck: by.deck,
      script: `insert({ parent: "${by.slide}", kind: "shape", name: "Card", radius: "{radius.card}", box: { x: 160, y: 400, w: 400, h: 200 } })`,
    })
    expect(made.ok, String(made.fields.note)).toBe(true)
    const card = () => by.now().nodes.get(made.fields.result as doom.NodeId)
    const theirs = await set(by.other, "gap.group", 24)
    expect(theirs.ok, String(theirs.fields.note)).toBe(true)

    const mine = await set(by.first, "radius.card", 14, runId)

    expect(mine.ok, String(mine.fields.note)).toBe(true)
    expect(doom.propOf(card(), "radius")).toBe(14)
    expect((await set(by.first, "gap.group", 60, runId)).fields).toMatchObject({ ok: false, refusal: "stale" })
    expect(doom.deckOf(by.now()).values).toEqual({ "gap.group": 24, "radius.card": 14 })
  })
})
