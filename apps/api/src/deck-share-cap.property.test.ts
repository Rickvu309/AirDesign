import { shareRoutes, templateLimits } from "@airdesign/catalog"
import fc from "fast-check"
import { afterAll, beforeAll, expect, it } from "vitest"

import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

type Role = "can-view" | "can-edit"
type Ask =
  | { readonly kind: "share"; readonly who: number; readonly role: Role }
  | { readonly kind: "unshare"; readonly who: number }

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("capowner")
})

afterAll(async () => {
  await stack.close()
})

const role = fc.constantFrom<Role>("can-view", "can-edit")
const ask: fc.Arbitrary<Ask> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ kind: fc.constant("share" as const), who: fc.nat(199), role }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("unshare" as const), who: fc.nat(199) }) },
)
const batch = fc.uniqueArray(ask, { minLength: 1, maxLength: 30, selector: (each) => each.who })

it("keeps a deck at or under its people cap whatever shares land at once, and always lets a role change through", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 90, max: templateLimits.people }),
      fc.array(batch, { minLength: 1, maxLength: 4 }),
      async (start, batches) => {
        const deck = await stack.deckOf(owner)
        const email = (who: number) => `cap${String(who)}-${deck}@example.com`
        await stack.admin.query(
          "insert into deck.deck_share (deck_id, email, role) select $1, unnest($2::text[]), 'can-view'",
          [deck, Array.from({ length: start }, (_, who) => email(who))],
        )
        const held = new Map<string, Role>(Array.from({ length: start }, (_, who) => [email(who), "can-view"]))
        for (const asks of batches) {
          const before = new Map(held)
          const answers = await Promise.all(
            asks.map((each) =>
              stack.post(
                each.kind === "share" ? shareRoutes.share.path : shareRoutes.unshare.path,
                each.kind === "share"
                  ? { deck, email: email(each.who), role: each.role }
                  : { deck, email: email(each.who) },
                owner,
              ),
            ),
          )
          asks.forEach((each, at) => {
            const answer = answers[at]!
            const named = email(each.who)
            if (each.kind === "unshare") {
              expect(answer.ok).toBe(true)
              held.delete(named)
              return
            }
            if (before.has(named)) expect(answer.ok).toBe(true)
            if (answer.ok === true) held.set(named, each.role)
            else expect(answer).toEqual({ ok: false, refusal: "limit" })
          })
          const stored = await stack.admin.query<{ email: string; role: Role }>(
            "select email, role from deck.deck_share where deck_id = $1",
            [deck],
          )
          expect(stored.rows.length).toBeLessThanOrEqual(templateLimits.people)
          expect(new Map(stored.rows.map((row) => [row.email, row.role]))).toEqual(held)
          const fresh = asks.filter((each) => each.kind === "share" && !before.has(email(each.who))).length
          const gone = asks.filter((each) => each.kind === "unshare" && before.has(email(each.who))).length
          const kept = asks.filter(
            (each, at) => each.kind === "share" && !before.has(email(each.who)) && answers[at]!.ok === true,
          ).length
          expect(kept).toBeGreaterThanOrEqual(Math.min(fresh, templateLimits.people - before.size))
          expect(kept).toBeLessThanOrEqual(Math.min(fresh, templateLimits.people - before.size + gone))
        }
      },
    ),
    { numRuns: 12 },
  )
}, 60_000)
