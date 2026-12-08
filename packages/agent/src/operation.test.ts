import { airaTools, catalog, projectTools, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { callTool, guides, type DeckHost, type Session } from "./index.js"
import { operations } from "./operations/list.js"
import { scriptFunctions } from "./execute-tool.js"
import type { OperationContext } from "./operation.js"
import { verbs } from "./verb-fields.js"
import { brandImages } from "./testing/brand-logos.js"
import { memoryDecks, started } from "./testing/memory-decks.js"

const answerBytes = 24_000
const estimate = doom.measureWith({})

function agent() {
  const decks = memoryDecks(started)
  const host: DeckHost = {
    ...decks,
    images: brandImages,
    measure: async () => ({ measure: estimate, missing: new Map() }),
  }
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
      .filter((node) => node.type === "deck" || doom.onDeck(fold.nodes, node.id))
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

  it("each have a name no other script function has", () => {
    expect(scriptFunctions.filter((name, at) => scriptFunctions.indexOf(name) !== at)).toEqual([])
  })
})

const operationList = (() => {
  const markdown = guides().find((guide) => guide.name === "execute")?.markdown ?? ""
  const from = markdown.indexOf("\n## Operations\n")
  const to = markdown.indexOf("\n## ", from + 1)
  return from === -1 ? "" : markdown.slice(from, to === -1 ? undefined : to)
})()

class Stopped extends Error {}

function stopping(): OperationContext {
  const stop = () => {
    throw new Stopped()
  }
  const view = started()
  return {
    view,
    opened: { ok: true, deck: "deck" as DeckId, rev: view.rev, fold: view },
    node: stop,
    edit: stop,
    step: stop,
    refuse: stop,
    detached: stop,
    screenshot: stop,
    laid: stop,
    fetches: true,
    images: stop,
    pictures: stop,
    named: stop,
    read: stop,
  }
}

async function readsOf(run: (at: OperationContext, fields: never) => unknown, given: Record<string, unknown>) {
  const read = new Set<string>()
  const fields = new Proxy(given, {
    get: (target, key, receiver) => {
      if (typeof key === "string") read.add(key)
      return Reflect.get(target, key, receiver)
    },
    has: (target, key) => {
      if (typeof key === "string") read.add(key)
      return Reflect.has(target, key)
    },
  })
  try {
    await run(stopping(), fields as never)
  } catch {
    return read
  }
  return read
}

const withSlide = (example: string) => `const slide = get().slides[0]\n${example}`

describe.each(Object.entries(operations))("the %s operation", (key, operation) => {
  it("is listed under its own name", () => {
    expect(operation.name).toBe(key)
  })

  it("is named in the execute guide's list of operations, or in the guide it names", () => {
    const named =
      operation.guide === undefined
        ? operationList
        : (guides().find((guide) => guide.name === operation.guide)?.markdown ?? "")
    expect(named).toContain(`\`${operation.name}(`)
  })

  it("reads no field it does not list", async () => {
    const all = Object.fromEntries(operation.fields.map((field) => [field, "x"]))
    const read = [...(await readsOf(operation.run, all))]
    expect(read.filter((field) => !operation.fields.includes(field as never))).toEqual([])
  })

  it("takes each field it lists", async () => {
    const { call, deck } = agent()
    const id = await deck()
    for (const field of operation.fields) {
      const alone = await call("execute", { deck: id, script: `${operation.name}({ ${field}: "x" })` })
      const opened = await call("execute", {
        deck: id,
        script: `${operation.name}(${JSON.stringify({ ...operation.open, [field]: "x" })})`,
      })
      const refused = [alone, opened].every(
        (answer) => answer.fields.fault === "unknown" && answer.fields.field === field,
      )
      expect(refused, field).toBe(false)
    }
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

  it(
    operation.writes === true
      ? "lands what its example sets as one Doom edit that undoing the run takes back"
      : "lands nothing from its example",
    async () => {
      const { call, deck, shape } = agent()
      const id = await deck()
      const before = shape(id)
      const answer = await call("execute", { deck: id, script: withSlide(operation.example) })
      if (operation.writes !== true) {
        expect(answer.fields.runId).toBeUndefined()
        return expect(shape(id)).toEqual(before)
      }
      expect(typeof answer.fields.runId).toBe("string")
      expect(shape(id)).not.toEqual(before)
      const undone = await call("undo_run", { deck: id, runId: answer.fields.runId })
      expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
      expect(shape(id)).toEqual(before)
    },
  )
})
