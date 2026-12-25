import { airaTools, catalog, projectTools, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { contextOf, newPlan } from "./execute-ops.js"
import { scriptFunctions } from "./execute-tool.js"
import { callTool, guides, type DeckHost, type Session } from "./index.js"
import type { AccountContext, AccountOperation, Operation, OperationContext } from "./operation.js"
import { operations } from "./operations/list.js"
import { brandImages } from "./testing/brand-logos.js"
import { evalTemplates } from "./testing/eval-deck.js"
import { photoStandIn } from "./testing/photo-stand-in.js"
import { memoryDecks, started } from "./testing/memory-decks.js"
import { verbs } from "./verb-fields.js"

const answerBytes = 24_000
const estimate = doom.measureWith({})

function agent() {
  const decks = memoryDecks(started, new Map(), evalTemplates())
  const sent: doom.Write[][] = []
  const host: DeckHost = {
    ...decks,
    images: brandImages,
    measure: async () => ({ measure: estimate, missing: new Map() }),
    sharing: async (ask) => ({ ok: true, value: { done: ask.verb } }),
    photo: photoStandIn(),
    uploadLink: async () => ({ ok: true, url: "https://upload.example/u/1", expires: "2026-12-08T10:00:00Z" }),
    photos: async () => ({ ok: true, from: "stock", photos: [] }),
    admin: async () => ({ people: [], hidden: 0 }),
    adminFeedback: async () => ({ ok: true, handled: null }),
    adminCredits: async () => ({ ok: true, credits: 500, creditHistory: [] }),
    edit: async (deck, edit) => {
      sent.push(JSON.parse(JSON.stringify(edit.writes)))
      return decks.edit(deck, edit)
    },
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
  return { call, deck, shape, host, sent }
}

type Any = Operation | AccountOperation

const deckless = (operation: Any) => operation.deck === "none"

const script = (operation: Any, text: string) => (deckless(operation) ? text : `const slide = get().slides[0]\n${text}`)

const calling = (operation: Any, id: DeckId, text: string) =>
  deckless(operation) ? { script: text } : { deck: id, script: text }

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
  "templates",
  "template",
  "people",
  "share",
  "unshare",
  "shareLink",
  "templateAccess",
  "publishTemplate",
  "makeTemplate",
  "presentLink",
  "uploadLink",
  "createDeck",
]

describe("the operations a script holds", () => {
  it("are listed to the script in the order they had before operations were files", async () => {
    const { call, deck } = agent()
    const answer = await call("execute", { deck: await deck(), script: "Object.keys(globalThis)" })
    const listed = answer.fields.result as string[]
    expect(listed.filter((name) => scriptOrder.includes(name))).toEqual(scriptOrder)
    expect(scriptFunctions.slice(0, scriptOrder.length)).toEqual(scriptOrder)
  })

  it("each have one name, so no file takes over another operation", () => {
    expect(verbs.filter((verb, at) => verbs.indexOf(verb) !== at)).toEqual([])
  })

  it("each have a name no other script function has", () => {
    expect(scriptFunctions.filter((name, at) => scriptFunctions.indexOf(name) !== at)).toEqual([])
  })

  it("step only paste, rebuild, define and repaint, and send every other intent through edit's checks", async () => {
    const { deck, host } = agent()
    const opened = await host.open(await deck())
    if (!opened.ok) throw new Error("the deck opens")
    const slide = doom.slidesOf(opened.fold)[0]!.id
    const at = contextOf(newPlan(opened, host, "once", { id: "contract" }, undefined, new Set()), 1, "move")
    await expect(at.step({ op: "remove", targets: [slide] } as never)).rejects.toThrow(
      "move sent a remove intent to step, which takes only paste, rebuild, define and repaint: send it through edit",
    )
  })
})

const operationList = (() => {
  const markdown = guides("deck").find((guide) => guide.name === "execute")?.markdown ?? ""
  const from = markdown.indexOf("\n## Operations\n")
  const to = markdown.indexOf("\n## ", from + 1)
  return from === -1 ? "" : markdown.slice(from, to === -1 ? undefined : to)
})()

class Stopped extends Error {}

const stop = () => {
  throw new Stopped()
}

function stoppingDeck(): OperationContext {
  const view = started()
  return {
    account: "anna@example.com",
    view,
    product: "deck",
    opened: { ok: true, deck: "deck" as DeckId, rev: view.rev, fold: view },
    node: stop,
    edit: stop,
    step: stop,
    allOrNothing: stop,
    refuse: stop,
    detached: stop,
    guarded: stop,
    screenshot: stop,
    exportDeck: stop,
    sheet: stop,
    laid: stop,
    fetches: true,
    images: stop,
    photo: { recipes: stop, bake: stop, shadow: stop },
    traceImage: stop,
    pictures: stop,
    named: stop,
    read: stop,
    retired: stop,
    swapped: stop,
  }
}

function stoppingAccount(): AccountContext {
  return {
    host: { open: stop, templates: stop, template: stop, sharing: stop, uploadLink: stop, photos: stop },
    once: "once",
    deck: "deck" as DeckId,
    refuse: stop,
    shared: stop,
    show: stop,
    created: false,
    create: stop,
  }
}

async function readsOf(operation: Any, given: Record<string, unknown>) {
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
    if (operation.deck === undefined) await operation.run(stoppingDeck(), fields)
    else await operation.run(stoppingAccount(), fields)
  } catch {
    return read
  }
  return read
}

const personOnly = new Set(["share"])

const fileOf = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

describe.each(Object.entries(operations as Readonly<Record<string, Any>>))("the %s operation", (key, operation) => {
  it("is listed under its own name", () => {
    expect(operation.name).toBe(key)
  })

  it("is named in the execute guide's list of operations, or in the guide it names", () => {
    const named =
      operation.guide === undefined
        ? operationList
        : (guides("deck").find((guide) => guide.name === operation.guide)?.markdown ?? "")
    expect(named).toContain(`\`${operation.name}(`)
  })

  it("reads no field it does not list", async () => {
    const all = Object.fromEntries(operation.fields.map((field) => [field, "x"]))
    const read = [...(await readsOf(operation, all))]
    expect(read.filter((field) => !operation.fields.includes(field))).toEqual([])
  })

  it("takes each field it lists", async () => {
    const { call, deck } = agent()
    const id = await deck()
    const open = operation.deck === undefined ? operation.open : undefined
    for (const field of operation.fields) {
      const alone = await call("execute", calling(operation, id, `${operation.name}({ ${field}: "x" })`))
      const opened = await call(
        "execute",
        calling(operation, id, `${operation.name}(${JSON.stringify({ ...open, [field]: "x" })})`),
      )
      const refused = [alone, opened].every(
        (answer) => answer.fields.fault === "unknown" && answer.fields.field === field,
      )
      expect(refused, field).toBe(false)
    }
  })

  it("refuses a field it does not take", async () => {
    const { call, deck } = agent()
    const answer = await call("execute", calling(operation, await deck(), `${operation.name}({ notAField: 1 })`))
    expect(answer.fields).toMatchObject({ ok: false, refusal: "field" })
    if (operation.deck === undefined)
      return expect(answer.fields.note).toContain(
        `${operation.name} takes no notAField. Its fields: ${operation.fields.join(", ")}.`,
      )
    expect(answer.fields.field === undefined || answer.fields.field === "notAField").toBe(true)
  })

  it("answers its example under the execute answer's size, through the tool Aira and MCP both call", async () => {
    expect(operation.example).toContain(`${operation.name}(`)
    expect(projectTools(catalog).map((tool) => tool.name)).toContain("airdesign_execute")
    expect(airaTools.map((tool) => tool.name)).toContain("airdesign_execute")
    const { call, deck } = agent()
    const answer = await call("execute", calling(operation, await deck(), script(operation, operation.example)))
    if (personOnly.has(operation.name)) return expect(answer.fields).toMatchObject({ ok: false, refusal: "person" })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(Buffer.byteLength(JSON.stringify(answer.fields))).toBeLessThanOrEqual(answerBytes)
  })

  const writes = operation.deck === undefined && operation.writes === true

  it(
    writes
      ? "lands what its example sets as one Doom edit that undoing the run takes back"
      : "lands nothing from its example",
    async () => {
      const { call, deck, shape } = agent()
      const id = await deck()
      const before = shape(id)
      const answer = await call("execute", calling(operation, id, script(operation, operation.example)))
      if (!writes) {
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

  it("lands exactly the writes recorded for its example", async () => {
    const { call, deck, sent } = agent()
    const id = await deck()
    const from = sent.length
    await call("execute", calling(operation, id, script(operation, operation.example)))
    const lines = sent.slice(from).map((writes) => `${writes.map((write) => JSON.stringify(write)).join("\n")}\n`)
    await expect(lines.join("\n")).toMatchFileSnapshot(`./operations/${fileOf(operation.name)}.writes.jsonl`)
  })
})
