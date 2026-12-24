import { deckRoutes } from "@airdesign/catalog"
import fc from "fast-check"
import { afterAll, beforeAll, expect, it } from "vitest"

import { listDoom } from "./doom/deck-pages.js"
import { type SharingStack, sharingStack } from "./testing/sharing-stack.js"

type Between = { readonly kind: "edit" | "trash" | "delete" | "create"; readonly pick: number }

const between: fc.Arbitrary<Between> = fc.record({
  kind: fc.constantFrom("edit", "edit", "trash", "delete", "create"),
  pick: fc.nat(20),
})

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack()
})

afterAll(async () => {
  await stack.close()
})

it("pages newest-made first through every deck still listed exactly once, edited or not, whatever is trashed, deleted or made between pages", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 1, max: 9 }),
      fc.integer({ min: 1, max: 4 }),
      fc.array(fc.array(between, { maxLength: 3 }), { minLength: 1, maxLength: 6 }),
      async (count, limit, changes) => {
        const person = await stack.person("pages")
        const decks: string[] = []
        for (let made = 0; made < count; made += 1) decks.push(await stack.deckOf(person))
        const touched = new Set<string>()
        const gone = new Set<string>()
        const seen: string[] = []
        let cursor: string | undefined
        let last: string | undefined
        for (let page = 0; page < 30; page += 1) {
          const listed = await listDoom(stack.deck, person.email, cursor, limit)
          if (!listed.ok) throw new Error(listed.refusal)
          expect(listed.decks.length).toBeLessThanOrEqual(limit)
          seen.push(...listed.decks.map((each) => each.deck))
          if (listed.next === undefined) break
          cursor = listed.next
          last = listed.decks.at(-1)?.deck
          for (const change of changes[page] ?? []) {
            const deck = change.pick === 0 && last !== undefined ? last : decks[change.pick % decks.length]!
            if (change.kind === "create") {
              touched.add(await stack.deckOf(person))
              continue
            }
            if (gone.has(deck)) continue
            if (change.kind === "edit") {
              expect((await stack.retitle(person, deck, `Title ${String(page)}`)).ok).toBe(true)
              continue
            }
            touched.add(deck)
            gone.add(deck)
            await stack.post(deckRoutes.trash.path, { deck }, person)
            if (change.kind === "delete") await stack.post(deckRoutes.delete.path, { decks: [deck] }, person)
          }
        }
        const throughout = decks.filter((deck) => !touched.has(deck))
        const made = seen.map((deck) => decks.indexOf(deck))
        expect(made, "a deck made between pages came after the page it was made behind").not.toContain(-1)
        expect(made, "decks came out of newest-made-first order").toEqual([...made].sort((one, two) => two - one))
        expect(new Set(seen).size, "a deck came twice").toBe(seen.length)
        expect(
          throughout.filter((deck) => !seen.includes(deck)),
          "a deck listed throughout was skipped",
        ).toEqual([])
      },
    ),
    {
      numRuns: 10,
      examples: [
        [3, 1, [[{ kind: "edit", pick: 0 }]]],
        [3, 1, [[{ kind: "delete", pick: 0 }]]],
      ],
    },
  )
}, 120_000)

it("refuses a cursor it did not hand out", async () => {
  const person = await stack.person("cursor")
  for (const cursor of ["deck", "12_bad id", "_deck", "99999999999999999_deck"])
    expect(await listDoom(stack.deck, person.email, cursor, 2)).toEqual({ ok: false, refusal: "cursor" })
})
