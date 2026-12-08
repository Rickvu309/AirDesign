import { airaTools, catalog, projectTools, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { callTool, guides, type DeckHost, type Session } from "./index.js"
import { operations } from "./operations/list.js"
import { verbs } from "./verb-fields.js"
import { memoryDecks, started } from "./testing/memory-decks.js"

const answerBytes = 24_000
const estimate = doom.measureWith({})

function agent() {
  const decks = memoryDecks(started)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "contract", mint: () => `minted${String(calls)}` }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(`airdesign_${name}`, args, session, host)
    return { ...answer, fields: answer.fields as Record<string, unknown> }
  }
  const deck = async () => (await call("execute", { script: "createDeck()" })).fields.deck as DeckId
  const shape = (id: DeckId) => {
    const fold = decks.decks.get(id)!
    return [...fold.nodes.values()]
      .filter((node) => node.type !== "deck" && doom.onDeck(fold.nodes, node.id))
      .map(({ rev: _rev, ...node }) => JSON.stringify(node))
      .sort()
  }
  return { call, deck, shape }
}

const scriptOrder = [
  "insert",
  "copy",
  "update",
  "replace",
  "move",
  "remove",
  "group",
  "ungroup",
  "balance",
  "variables",
  "get",
  "icons",
  "screenshot",
]

describe("the operations a script holds", () => {
  it("are listed to the script in the order they had before operations were files", async () => {
    const { call, deck } = agent()
    const answer = await call("execute", { deck: await deck(), script: "Object.keys(globalThis)" })
    const listed = answer.fields.result as string[]
    expect(listed.filter((name) => scriptOrder.includes(name))).toEqual(scriptOrder)
  })

  it("each have one name, so no file takes over another operation", () => {
    expect(verbs.filter((verb, at) => verbs.indexOf(verb) !== at)).toEqual([])
  })
})

const withSlide = (example: string) => `const slide = get().slides[0]\n${example}`

describe.each(Object.entries(operations))("the %s operation", (key, operation) => {
  it("is listed under its own name", () => {
    expect(operation.name).toBe(key)
  })

  it("is named in a guide an agent can read", () => {
    expect(guides().some((guide) => guide.markdown.includes(`\`${operation.name}(`))).toBe(true)
  })

  it("refuses a field it does not take, naming the fields it does", async () => {
    const { call, deck } = agent()
    const answer = await call("execute", { deck: await deck(), script: `${operation.name}({ notAField: 1 })` })
    expect(answer.fields).toMatchObject({ ok: false, refusal: "field", verb: operation.name })
    expect(answer.fields.note).toContain(
      `${operation.name} takes no notAField. Its fields: ${operation.fields.join(", ")}.`,
    )
  })

  it("answers its example under the execute answer's size, through the tool Aira and MCP both call", async () => {
    expect(operation.example).toContain(`${operation.name}(`)
    expect(projectTools(catalog).map((tool) => tool.name)).toContain("airdesign_execute")
    expect(airaTools.map((tool) => tool.name)).toContain("airdesign_execute")
    const { call, deck } = agent()
    const answer = await call("execute", { deck: await deck(), script: withSlide(operation.example) })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(Buffer.byteLength(JSON.stringify(answer.fields))).toBeLessThanOrEqual(answerBytes)
  })

  it("lands what it sets as one Doom edit that undoing the run takes back", async () => {
    const { call, deck, shape } = agent()
    const id = await deck()
    const before = shape(id)
    const answer = await call("execute", { deck: id, script: withSlide(operation.example) })
    if (typeof answer.fields.runId !== "string") return expect(shape(id)).toEqual(before)
    expect(shape(id)).not.toEqual(before)
    const undone = await call("undo_run", { deck: id, runId: answer.fields.runId })
    expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
    expect(shape(id)).toEqual(before)
  })
})
