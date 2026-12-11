import { expect, it } from "vitest"
import { guestFoldPath, guestMediaPath, presentMediaPath, presentPagePath, templateMediaPath } from "./share-wire.js"
import { scrubbed, scrubbedText } from "./telemetry-scrub.js"

const token = "Qx7_kP2mZr9aBcDeFgHiJk"

it("hides a present link's token in its page path and its picture and fold addresses", () => {
  const page = `https://studio.airdesign.app${presentPagePath(token)}`
  expect(scrubbedText(page)).toBe("https://studio.airdesign.app/p/[Filtered]")
  expect(scrubbedText(`GET ${presentMediaPath(token, "a".repeat(64))}`)).toBe(
    `GET /decks/present/media?token=[Filtered]&sha256=${"a".repeat(64)}`,
  )
})

it("hides sign-in and upload tokens, signed storage addresses and authorization values, and keeps the rest of the address", () => {
  expect(scrubbedText("https://studio.airdesign.app/sign-in/link?token=abc.def")).toBe(
    "https://studio.airdesign.app/sign-in/link?token=[Filtered]",
  )
  expect(scrubbedText("/decks/images/upload?token=zzzzzzzz then /s/deck-1?view=grid")).toBe(
    "/decks/images/upload?token=[Filtered] then /s/[Filtered]?view=grid",
  )
  expect(scrubbedText("https://r2.example/media/a?X-Amz-Credential=c&X-Amz-Signature=s&expires=1")).toBe(
    "https://r2.example/media/a?X-Amz-Credential=[Filtered]&X-Amz-Signature=[Filtered]&expires=1",
  )
  expect(scrubbedText("/oauth/authorize?client_id=c&code_challenge=x&state=y")).toBe(
    "/oauth/authorize?client_id=c&code_challenge=[Filtered]&state=[Filtered]",
  )
  expect(scrubbedText("Authorization: Bearer abcdefgh12345678")).toBe("Authorization: Bearer [Filtered]")
})

it("walks plain objects and arrays, hides values under secret names, and leaves numbers, releases and other objects alone", () => {
  const kept = new Date(0)
  const event = {
    release: "1a2b3c4d5e",
    transaction: presentPagePath(token),
    request: { url: `https://studio.airdesign.app${presentPagePath(token)}`, headers: { Cookie: "s=1" } },
    breadcrumbs: [{ data: { url: presentMediaPath(token, "b"), status_code: 200 } }],
    contexts: { when: kept },
  }
  const clean = scrubbed(event)
  expect(clean).toEqual({
    release: "1a2b3c4d5e",
    transaction: "/p/[Filtered]",
    request: { url: "https://studio.airdesign.app/p/[Filtered]", headers: { Cookie: "[Filtered]" } },
    breadcrumbs: [{ data: { url: "/decks/present/media?token=[Filtered]&sha256=b", status_code: 200 } }],
    contexts: { when: kept },
  })
  expect(JSON.stringify(clean)).not.toContain(token)
})

it("hides the id of a deck or template in every address that opens it for anyone the link reaches, and keeps the route", () => {
  const deck = "kV3pQ9xZ2mLw7RtYb8NcJd4F"
  const template = "t9Hs2LmQ7xWv"
  const sha = "c".repeat(64)
  const seen = [
    `https://studio.airdesign.app/s/${deck}`,
    `https://studio.airdesign.app/s/${deck}?slide=3#grid`,
    `https://studio.airdesign.app/t/${template}`,
    `GET ${guestFoldPath(deck)}`,
    `GET ${guestMediaPath(deck, sha)}`,
    `GET ${templateMediaPath(template, sha)}`,
    `https://studio.airdesign.app/deck-view.html?deck=${deck}`,
    `Could not open /s/${deck}.`,
  ].map(scrubbedText)
  expect(seen).toEqual([
    "https://studio.airdesign.app/s/[Filtered]",
    "https://studio.airdesign.app/s/[Filtered]?slide=3#grid",
    "https://studio.airdesign.app/t/[Filtered]",
    "GET /decks/guest/fold?deck=[Filtered]",
    `GET /decks/guest/media?deck=[Filtered]&sha256=${sha}`,
    `GET /templates/media?template=[Filtered]&sha256=${sha}`,
    "https://studio.airdesign.app/deck-view.html?deck=[Filtered]",
    "Could not open /s/[Filtered].",
  ])
  const event = scrubbed({ request: { data: { deck, template, sha256: sha } }, tags: { route: "/s/:deck" } })
  expect(event).toEqual({
    request: { data: { deck: "[Filtered]", template: "[Filtered]", sha256: sha } },
    tags: { route: "/s/:deck" },
  })
  expect(JSON.stringify([seen, event])).not.toMatch(new RegExp(`${deck}|${template}`))
})

it("hides the account and deck in a signed storage address the browser reads a picture from, and keeps the picture's hash", () => {
  const deck = "kV3pQ9xZ2mLw7RtYb8NcJd4F"
  const account = "e".repeat(64)
  const sha = "c".repeat(64)
  const signed = `https://acct.r2.cloudflarestorage.com/bucket/media/${account}/${deck}/${sha}?X-Amz-Signature=s`
  expect(scrubbedText(`GET ${signed}`)).toBe(
    `GET https://acct.r2.cloudflarestorage.com/bucket/media/[Filtered]/${sha}?X-Amz-Signature=[Filtered]`,
  )
  expect(scrubbedText(`/verify-original/media/${account}/${deck}/${sha}`)).toBe(
    `/verify-original/media/[Filtered]/${sha}`,
  )
})

it("hides a secret in a bare query string, as the server's spans keep it apart from the path", () => {
  const deck = "kV3pQ9xZ2mLw7RtYb8NcJd4F"
  const span = scrubbed({
    "url.query": { value: `deck=${deck}`, type: "string" },
    "url.full": { value: `http://api/decks/guest/fold?deck=${deck}`, type: "string" },
  })
  expect(span).toEqual({
    "url.query": { value: "deck=[Filtered]", type: "string" },
    "url.full": { value: "http://api/decks/guest/fold?deck=[Filtered]", type: "string" },
  })
  expect(scrubbedText(`template=${deck}&sha256=c`)).toBe("template=[Filtered]&sha256=c")
  expect(scrubbedText("view=grid&q=plan")).toBe("view=grid&q=plan")
})

it("leaves other paths that hold an s or t segment and other query keys alone", () => {
  expect(scrubbedText("/screens/s53-01-templates-community-explore?decks=2&tab=mine")).toBe(
    "/screens/s53-01-templates-community-explore?decks=2&tab=mine",
  )
  expect(scrubbedText("/community /u/ana-lee /p")).toBe("/community /u/ana-lee /p")
})
