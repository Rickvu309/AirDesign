import { expect, it } from "vitest"
import { presentMediaPath, presentPagePath } from "./share-wire.js"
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
    "/decks/images/upload?token=[Filtered] then /s/deck-1?view=grid",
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
