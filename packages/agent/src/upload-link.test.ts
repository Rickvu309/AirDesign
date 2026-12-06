import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import type { UploadLink } from "./deck-host.js"
import { evalDeck, evalTemplates } from "./testing/eval-deck.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Answer = Record<string, any>

function agent(uploadLink?: DeckHost["uploadLink"]) {
  const decks: DeckHost = {
    ...memoryDecks(evalDeck, new Map([["deck", evalDeck()]]), evalTemplates()),
    ...(uploadLink === undefined ? {} : { uploadLink }),
  }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  return async (script: string) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool("airdesign_execute", { script, deck: "deck" }, session, decks)
    return { ok: result.ok, fields: result.fields as Answer }
  }
}

const link: UploadLink = {
  ok: true,
  url: "https://app.example/decks/images/upload?token=t",
  expires: "2026-12-06T03:15:00Z",
}

describe("uploadLink() hands the agent a link for files on its machine", () => {
  it("answers the link for the open deck with how to post a file to it, and changes nothing", async () => {
    const asked: string[] = []
    const execute = agent(async (deck) => {
      asked.push(deck)
      return link
    })
    const answer = await execute("uploadLink()")
    expect(answer.ok).toBe(true)
    expect(asked).toEqual(["deck"])
    expect(answer.fields.result).toMatchObject({ url: link.url, expires: link.expires })
    expect(answer.fields.result.how).toContain("curl --data-binary @photo.png")
    expect(answer.fields.note).toBe("Nothing changed: the script only read the deck.")
  })

  it("refuses fields, a deck the agent can only view, and a host with no storage", async () => {
    const fields = await agent(async () => link)('uploadLink({ deck: "other" })')
    expect(fields.fields).toMatchObject({ ok: false, refusal: "field" })
    const viewer = await agent(async () => ({ ok: false, refusal: "owner" }) as const)("uploadLink()")
    expect(viewer.fields).toMatchObject({ ok: false, refusal: "owner" })
    expect(viewer.fields.note).toContain("view this deck but not edit it")
    const none = await agent()("uploadLink()")
    expect(none.fields).toMatchObject({ ok: false, refusal: "store" })
  })
})
