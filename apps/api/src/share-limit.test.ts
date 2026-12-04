import { shareRoutes, templateLimits, templateRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"

import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
})

afterAll(async () => {
  await stack.close()
})

const invitees = (count: number) => Array.from({ length: count }, (_, index) => `full${String(index)}@example.com`)

it("changes the role of someone already on a full deck, and refuses one more person", async () => {
  const deck = await stack.deckOf(owner)
  await stack.admin.query(
    "insert into deck.deck_share (deck_id, email, role) select $1, unnest($2::text[]), 'can-view'",
    [deck, invitees(templateLimits.people)],
  )
  const changed = await stack.post(
    shareRoutes.share.path,
    { deck, email: "full0@example.com", role: "can-edit" },
    owner,
  )
  expect(changed.ok).toBe(true)
  expect(changed.people).toContainEqual(expect.objectContaining({ email: "full0@example.com", role: "can-edit" }))
  expect(
    await stack.post(shareRoutes.share.path, { deck, email: "one-more@example.com", role: "can-view" }, owner),
  ).toEqual({ ok: false, refusal: "limit" })
})

it("invites someone already on a full template again, and refuses one more person", async () => {
  const template = await stack.seedTemplate(await stack.deckOf(owner), owner)
  await stack.admin.query("insert into deck.template_share (template_id, email) select $1, unnest($2::text[])", [
    template,
    invitees(templateLimits.people),
  ])
  expect((await stack.post(templateRoutes.share.path, { template, email: "full0@example.com" }, owner)).ok).toBe(true)
  expect(await stack.post(templateRoutes.share.path, { template, email: "one-more@example.com" }, owner)).toEqual({
    ok: false,
    refusal: "limit",
  })
})
