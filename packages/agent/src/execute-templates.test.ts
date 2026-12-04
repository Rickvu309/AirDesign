import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { evalDeck, evalTemplates, templateIds } from "./testing/eval-deck.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { templateImagesMissing, templatePublishFirst } from "./template-ops.js"
import { swatch } from "./testing/suite-art.js"

type Answer = Record<string, any>

function agent() {
  const decks = memoryDecks(evalDeck, new Map([["deck", evalDeck()]]), evalTemplates())
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  const execute = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      decks,
    )
    return { ok: result.ok, fields: result.fields as Answer }
  }
  return { decks, execute }
}

const ids = (answer: Answer) => (answer.fields.result as { id: string }[]).map((each) => each.id)

describe("templates() lists without a deck", () => {
  it("lists what is mine, shared with me and in Community, never an Everyone or a Restricted template of another", async () => {
    const { execute } = agent()
    const all = await execute("templates({})")
    expect(all.ok).toBe(true)
    expect(ids(all).sort()).toEqual(
      [templateIds.community, templateIds.invited, templateIds.mine, templateIds.draft].sort(),
    )
    expect(all.fields.note).toBe("Nothing changed: the script only read templates.")
    expect(ids(await execute('templates({ scope: "community" })'))).toEqual([templateIds.community])
    expect(ids(await execute('templates({ scope: "shared" })'))).toEqual([templateIds.invited])
    expect(ids(await execute('templates({ scope: "mine" })'))).toEqual([templateIds.mine, templateIds.draft])
  })

  it("finds by words in the name, description or tags, and keeps to the limit", async () => {
    const { execute } = agent()
    expect(ids(await execute('templates({ query: "partner" })'))).toEqual([templateIds.invited])
    expect(ids(await execute("templates({ limit: 1 })"))).toHaveLength(1)
  })

  it("answers each listed template in brief, without its owner's source deck", async () => {
    const { execute } = agent()
    const [first] = (await execute('templates({ scope: "community" })')).fields.result
    expect(first).toEqual({
      id: templateIds.community,
      name: "Seed pitch",
      description: "Seed pitch for a first meeting.",
      tags: ["Pitch"],
      author: { name: "Ada Lovelace", handle: "ada-lovelace" },
      visibility: "community",
      slides: 2,
      uses: 3,
      mine: false,
      published: true,
    })
  })

  it("refuses a scope it does not know and names the forms", async () => {
    const { execute } = agent()
    const refused = await execute('templates({ scope: "everyone" })')
    expect(refused.ok).toBe(false)
    expect(refused.fields).toMatchObject({ refusal: "field", field: "scope", op: 1, verb: "templates" })
    expect(String(refused.fields.note)).toContain("mine, shared, community, all")
  })
})

describe("template() reads one by id", () => {
  it("opens an Everyone template by its id, with its outline and theme", async () => {
    const { execute } = agent()
    const read = await execute(`template({ id: "${templateIds.everyone}" })`)
    expect(read.fields.result).toMatchObject({
      id: templateIds.everyone,
      outline: ["Board pitch", "The ask"],
      fonts: { heading: "Inter", body: "Inter" },
      colors: { accent1: swatch.asked },
    })
    expect(read.fields.result).not.toHaveProperty("deck")
  })

  it("names the source deck only to the template's owner", async () => {
    const { execute } = agent()
    expect((await execute(`template({ id: "${templateIds.mine}" })`)).fields.result).toMatchObject({
      deck: "mysource",
    })
  })

  it("refuses a Restricted template of another account as if it were not there", async () => {
    const { execute } = agent()
    const secret = await execute(`template({ id: "${templateIds.restricted}" })`)
    const absent = await execute('template({ id: "tnothere" })')
    expect(secret.ok).toBe(false)
    expect(secret.fields).toMatchObject({ refusal: "field", field: "id" })
    expect(secret.fields.note).toBe(absent.fields.note)
    expect(JSON.stringify(secret.fields)).not.toContain("Secret")
  })

  it("works inside a script on a deck too, without changing it", async () => {
    const { execute, decks } = agent()
    const before = decks.decks.get("deck" as never)
    const read = await execute(`template({ id: "${templateIds.community}" }).name`, "deck")
    expect(read.fields).toMatchObject({ ok: true, result: "Seed pitch" })
    expect(decks.decks.get("deck" as never)).toBe(before)
  })
})

describe("an unpublished or broken template", () => {
  it("marks the owner's unpublished template, and refuses a deck from it until it is published", async () => {
    const { execute, decks } = agent()
    const listed = (await execute('templates({ scope: "mine" })')).fields.result as { id: string; published: boolean }[]
    expect(listed.find((each) => each.id === templateIds.draft)?.published).toBe(false)
    expect((await execute(`template({ id: "${templateIds.draft}" })`)).fields.result).toMatchObject({
      published: false,
    })
    const refused = await execute(`createDeck({ template: "${templateIds.draft}" })`)
    expect(refused.fields).toMatchObject({ ok: false, refusal: "field", field: "template" })
    expect(refused.fields.note).toContain(templatePublishFirst)
    expect(decks.decks.size).toBe(1)
  })

  it("names missing images instead of saying the template is not open", async () => {
    const { execute, decks } = agent()
    const refused = await execute(`createDeck({ template: "${templateIds.imagesGone}" })`)
    expect(refused.fields).toMatchObject({ ok: false, refusal: "field", field: "template" })
    expect(refused.fields.note).toContain(templateImagesMissing)
    expect(decks.decks.size).toBe(1)
  })
})

describe("createDeck({ template })", () => {
  it("copies the template into a new deck with the name given", async () => {
    const { execute, decks } = agent()
    const made = await execute(`createDeck({ template: "${templateIds.everyone}", name: "Acme board" })`)
    expect(made.fields).toMatchObject({ ok: true, template: templateIds.everyone })
    const fold = decks.decks.get(made.fields.deck)!
    expect(doom.deckName(fold)).toBe("Acme board")
    expect(doom.slidesOf(fold)).toHaveLength(2)
  })

  it("finds a template and uses it in one script", async () => {
    const { execute, decks } = agent()
    const made = await execute(
      'const [found] = templates({ query: "seed", scope: "community" }); createDeck({ template: found.id })',
    )
    expect(made.ok).toBe(true)
    expect(doom.deckName(decks.decks.get(made.fields.deck)!)).toBe("Seed pitch")
  })

  it("refuses a style beside a template, and creates nothing", async () => {
    const { execute, decks } = agent()
    const refused = await execute(`createDeck({ template: "${templateIds.everyone}", style: "neutral" })`)
    expect(refused.ok).toBe(false)
    expect(refused.fields).toMatchObject({ refusal: "field", field: "style" })
    expect(decks.decks.size).toBe(1)
  })

  it("refuses a template this account cannot read, and creates nothing", async () => {
    const { execute, decks } = agent()
    const refused = await execute(`createDeck({ template: "${templateIds.restricted}" })`)
    expect(refused.ok).toBe(false)
    expect(refused.fields).toMatchObject({ refusal: "field", field: "template" })
    expect(decks.decks.size).toBe(1)
  })
})
