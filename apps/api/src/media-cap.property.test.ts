import { createHash } from "node:crypto"
import { type DeckId, storedPicture } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"
import fc from "fast-check"
import { afterAll, beforeAll, expect, it } from "vitest"

import { uploadMedia } from "./doom/media.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("mediacap")
})

afterAll(async () => {
  await stack.close()
})

const sha = (label: string) => storedPicture(createHash("sha256").update(label).digest("hex"))

const size = fc.oneof(
  fc.integer({ min: 1, max: limits.media - 1 }),
  fc.constantFrom(0, 1, limits.media - 1, limits.media, limits.media + 1),
)
const upload = fc.record({ picture: fc.nat(9), bytes: size })
const room = fc.oneof(fc.integer({ min: 0, max: limits.bytes }), fc.integer({ min: 0, max: 2 * limits.media }))

type Answer = { readonly ok: boolean; readonly refusal?: string }

it("keeps a deck's pictures under its byte cap and each picture under its own, whatever uploads land at once", async () => {
  await fc.assert(
    fc.asyncProperty(room, fc.array(upload, { minLength: 1, maxLength: 24 }), async (free, uploads) => {
      const deck = await stack.deckOf(owner)
      const filled = Math.max(0, limits.bytes - free)
      if (filled > 0)
        await stack.admin.query("insert into deck.media (key, deck, sha256, bytes) values ($1, $2, $3, $4)", [
          `filled/${deck}`,
          deck,
          sha(`filled ${deck}`),
          filled,
        ])
      const answers = (await Promise.all(
        uploads.map((each) =>
          uploadMedia(
            stack.deck,
            { deck: deck as DeckId, bytes: each.bytes, sha256: sha(`${deck} ${String(each.picture)}`) },
            owner.email,
            stack.store,
          ),
        ),
      )) as Answer[]
      const rows = (
        await stack.admin.query<{ sha256: string; bytes: number }>(
          "select sha256, bytes from deck.media where deck = $1 and key <> $2",
          [deck, `filled/${deck}`],
        )
      ).rows
      const total = filled + rows.reduce((sum, row) => sum + row.bytes, 0)
      expect(total).toBeLessThan(Math.max(limits.bytes, filled + 1))
      const stored = new Map(rows.map((row) => [row.sha256, row.bytes]))
      uploads.forEach((each, at) => {
        const answer = answers[at]!
        const kept = stored.get(sha(`${deck} ${String(each.picture)}`))
        if (each.bytes < 1 || each.bytes >= limits.media) expect(answer).toEqual({ ok: false, refusal: "limit" })
        else if (answer.ok) expect(kept).toBe(each.bytes)
        else if (answer.refusal === "present") expect(kept).not.toBe(each.bytes)
        else {
          expect(answer.refusal).toBe("limit")
          expect(total + each.bytes).toBeGreaterThanOrEqual(limits.bytes)
        }
      })
      for (const bytes of stored.values()) expect(bytes).toBeLessThan(limits.media)
    }),
    { numRuns: 30 },
  )
}, 90_000)
