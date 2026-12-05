import { shareGatePath, shareRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ask } from "./testing/harness.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("gateowner")
  await stack.admin.query("update session.account set name = 'Ada Lindqvist' where email = $1", [owner.email])
})

afterAll(async () => {
  await stack.close()
})

const gate = async (deck: string) => {
  const reply = await ask(stack.base, "GET", shareGatePath(deck))
  return { status: reply.status, text: reply.text, headers: reply.headers }
}

async function linkedDeck(access: "restricted" | "everyone", role: "can-view" | "can-edit", by = owner) {
  const deck = await stack.deckOf(by)
  expect(await stack.post(shareRoutes.link.path, { deck, access, role }, by)).toMatchObject({ ok: true })
  return deck
}

const refusal = { status: 200, text: JSON.stringify({ ok: false, refusal: "deck" }) }

describe("the share gate a signed-out visitor sees", () => {
  it("names the deck, its owner and the link's edit role when anyone with the link may edit", async () => {
    const deck = await linkedDeck("everyone", "can-edit")
    await stack.admin.query("update deck.doom set name = 'Q3 board review' where id = $1", [deck])
    const answer = await gate(deck)
    expect(answer.status).toBe(200)
    expect(JSON.parse(answer.text)).toEqual({
      ok: true,
      name: "Q3 board review",
      owner: "Ada Lindqvist",
      role: "can-edit",
    })
    expect(answer.headers["cache-control"]).toBe("no-store")
    expect(answer.text).not.toContain(owner.email)
    expect(answer.text).not.toContain("@")
  })

  it("gives the view role when anyone with the link may view", async () => {
    const deck = await linkedDeck("everyone", "can-view")
    expect(JSON.parse((await gate(deck)).text)).toMatchObject({ ok: true, role: "can-view" })
  })

  it("answers a null owner, never an email, when the owner has no name", async () => {
    const nameless = await stack.person("nameless")
    const deck = await linkedDeck("everyone", "can-edit", nameless)
    const answer = await gate(deck)
    expect(JSON.parse(answer.text)).toMatchObject({ ok: true, owner: null })
    expect(answer.text).not.toContain(nameless.email)
  })

  it("answers restricted, trashed, unknown and malformed decks with one identical refusal", async () => {
    const restricted = await linkedDeck("restricted", "can-edit")
    const trashed = await linkedDeck("everyone", "can-edit")
    await stack.admin.query("update deck.doom set trashed = now() where id = $1", [trashed])
    for (const deck of [restricted, trashed, "nosuchdeck0000", "bad deck!"])
      expect(await gate(deck)).toMatchObject(refusal)
  })
})
