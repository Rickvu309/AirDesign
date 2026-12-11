import { deckRoutes, guestFoldPath, guestMediaPath, shareRoutes } from "@airdesign/catalog"
import { orderKeyBetween } from "@airdesign/doom"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { ask } from "./testing/harness.js"
import { type Answer, type Person, type SharingStack, sharingStack, words } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person
let unnamed: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("guestowner")
  unnamed = await stack.person("unnamed")
  await stack.admin.query("update session.account set name = 'Ada Lindqvist' where email = $1", [owner.email])
})

afterAll(async () => {
  await stack.close()
})

type Role = "can-view" | "can-edit"
const linked = (deck: string, access: "restricted" | "everyone", role: Role = "can-view", who = owner) =>
  stack.post(shareRoutes.link.path, { deck, access, role }, who)
const guest = (deck: string) => ask(stack.base, "GET", guestFoldPath(deck))
const picture = (deck: string, sha256: string) => ask(stack.base, "GET", guestMediaPath(deck, sha256))
const square = (side: number) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${String(side)}" height="${String(side)}"/>`)
const fill = (asset: string) => [{ kind: "image", asset, fit: "fill" }]

const keys = [orderKeyBetween(null, null)]
for (let at = 0; at < 3; at += 1) keys.push(orderKeyBetween(keys.at(-1)!, null))
const slide = (id: string, at: number, extra: Record<string, unknown> = {}) => [
  { node: id, prop: "type", value: "slide" },
  { node: id, prop: "parent", value: { id: startIds.row, at: keys[at] } },
  ...Object.entries(extra).map(([prop, value]) => ({ node: id, prop, value })),
]

async function fourSlides(who = owner): Promise<string> {
  const deck = await stack.deckOf(who)
  const landed = await stack.edit(who, deck, [
    { node: startIds.slide, prop: "notes", value: words("Only the presenter reads this") },
    { node: "b:1", prop: "type", value: "frame" },
    { node: "b:1", prop: "parent", value: { id: startIds.slide, at: keys[1] } },
    { node: "b:1", prop: "origin", value: { block: "kpi", props: { value: "$47.3M ACQUISITION PRICE" } } },
    { node: "h:1", prop: "type", value: "shape" },
    { node: "h:1", prop: "parent", value: { id: startIds.slide, at: orderKeyBetween(null, null) } },
    { node: "h:1", prop: "hidden", value: true },
    ...slide("k:1", 1, { skipped: true }),
    ...slide("k:2", 2, { hidden: true }),
    ...slide("k:3", 3),
  ] as never)
  expect(landed.ok).toBe(true)
  return deck
}

describe("a deck anyone with the link may open", () => {
  for (const role of ["can-edit", "can-view"] as const)
    it(`shows a signed-out guest its name, owner, ${role} role and a stripped fold`, async () => {
      const deck = await fourSlides()
      expect((await linked(deck, "everyone", role)).ok).toBe(true)
      const shown = await guest(deck)
      expect(shown.status).toBe(200)
      expect(shown.headers["cache-control"]).toBe("no-store")
      expect(shown.headers["x-robots-tag"]).toBe("noindex, nofollow")
      const answer = shown.json as Answer
      expect(answer).toMatchObject({ ok: true, name: expect.any(String), owner: "Ada Lindqvist", role })
      const nodes = Object.keys(answer.fold.nodes)
      expect(nodes).toEqual(expect.arrayContaining([startIds.slide, "b:1", "k:3"]))
      for (const gone of ["h:1", "k:1", "k:2"]) expect(nodes).not.toContain(gone)
      expect(answer.fold).toMatchObject({ revs: {}, onces: {}, runs: {} })
      for (const leak of ["Only the presenter reads this", '"notes"', '"origin"', "ACQUISITION", owner.email])
        expect(shown.text).not.toContain(leak)
    })

  it("answers a null owner, never an email, when the owner has no name", async () => {
    const deck = await stack.deckOf(unnamed)
    expect((await linked(deck, "everyone", "can-view", unnamed)).ok).toBe(true)
    const shown = await guest(deck)
    expect(shown.json).toMatchObject({ ok: true, owner: null })
    expect(shown.text).not.toContain(unnamed.email)
  })

  it("answers one identical refusal for a restricted, trashed, unknown or malformed deck", async () => {
    const restricted = await stack.deckOf(owner)
    const trashed = await stack.deckOf(owner)
    expect((await linked(trashed, "everyone", "can-edit")).ok).toBe(true)
    expect((await stack.post(deckRoutes.trash.path, { deck: trashed }, owner)).ok).toBe(true)
    const answers = await Promise.all([restricted, trashed, "nosuchdeck00", "../bad deck"].map(guest))
    for (const refused of answers) {
      expect(refused.status).toBe(404)
      expect(refused.text).toBe(answers[0]!.text)
      expect(refused.json).toEqual({ ok: false, refusal: "deck" })
      expect(refused.headers["cache-control"]).toBe("no-store")
      expect(refused.headers["x-robots-tag"]).toBe("noindex, nofollow")
    }
  })

  it("serves only the pictures its shown slides paint, and none once the link is restricted", async () => {
    const deck = await fourSlides()
    const sha = await stack.upload(owner, deck, square(3))
    const hiddenSha = await stack.upload(owner, deck, square(4))
    const unplacedSha = await stack.upload(owner, deck, square(6))
    const placed = await stack.edit(owner, deck, [
      { node: "b:1", prop: "fills", value: fill(sha) },
      { node: "h:1", prop: "fills", value: fill(hiddenSha) },
    ] as never)
    expect(placed.ok).toBe(true)
    const other = await stack.deckOf(owner)
    const otherSha = await stack.upload(owner, other, square(5))
    expect((await picture(deck, sha)).status).toBe(404)
    expect((await linked(deck, "everyone", "can-view")).ok).toBe(true)
    const own = await picture(deck, sha)
    expect(own.status).toBe(200)
    expect(own.headers["content-type"]).toBe("image/png")
    expect(own.headers["x-robots-tag"]).toBe("noindex, nofollow")
    expect(own.headers["x-content-type-options"]).toBe("nosniff")
    for (const refused of [hiddenSha, unplacedSha, otherSha]) expect((await picture(deck, refused)).status).toBe(404)
    expect((await picture(other, otherSha)).status).toBe(404)
    expect((await linked(deck, "restricted")).ok).toBe(true)
    expect((await picture(deck, sha)).status).toBe(404)
  })
})
