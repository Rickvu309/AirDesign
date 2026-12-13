import { createHash } from "node:crypto"
import { deckRoutes, templateRoutes } from "@airdesign/catalog"
import { type DeckId, storedPicture } from "@airdesign/catalog"
import fc from "fast-check"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

import { drainOriginals } from "./doom/original.js"
import { dropMedia, keepMedia } from "./doom/media.js"
import { type SharingStack, sharingStack } from "./testing/sharing-stack.js"

type Step =
  | { readonly kind: "failedCall" | "landedCall" | "unpaint"; readonly image: number }
  | { readonly kind: "publish" | "use" | "deleteUsed" | "drain" | "expire" }

const pictures = [0, 1, 2].map((each) => Buffer.from(`a fetched picture ${String(each)}`))
const shaOf = (image: number) => storedPicture(createHash("sha256").update(pictures[image]!).digest("hex"))

const step: fc.Arbitrary<Step> = fc.oneof(
  fc.record({ kind: fc.constantFrom("failedCall", "landedCall", "unpaint"), image: fc.integer({ min: 0, max: 2 }) }),
  fc.record({ kind: fc.constantFrom("publish", "use", "deleteUsed", "drain", "drain", "expire") }),
) as fc.Arbitrary<Step>

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack()
})

afterAll(async () => {
  await stack.close()
})

async function runSteps(steps: readonly Step[]): Promise<void> {
  const person = await stack.person("held")
  const deck = (await stack.deckOf(person)) as DeckId
  const template = await stack.seedTemplate(deck, person)
  const painted = new Map<number, string[]>()
  const used: string[] = []
  let useAttempts = 0
  let node = 0
  const ownedPrefix = `media/${createHash("sha256").update(person.email).digest("hex")}/`
  const held = async () =>
    new Set(
      (
        await stack.admin.query<{ key: string }>(
          `select m.key from deck.media m join deck.doom d on d.id = m.deck where d.owner = $1
           union select key from deck.template_media where template_id = $2`,
          [person.email, template],
        )
      ).rows.map((row) => row.key),
    )
  const stored = () =>
    [...stack.store.objects.keys()].filter(
      (key) => key.startsWith(ownedPrefix) || key.startsWith(`templates/${template}/`),
    )
  const drain = () => drainOriginals(stack.admin, stack.store, { owner: person.email, batch: 1000 })
  const expire = () =>
    stack.admin.query("update deck.original_delete set expires = now() - interval '1 second' where owner = $1", [
      person.email,
    ])

  for (const each of steps) {
    if (each.kind === "failedCall" || each.kind === "landedCall") {
      const kept = await keepMedia(stack.deck, deck, pictures[each.image]!, person.email, stack.store)
      expect(kept.ok).toBe(true)
      if (each.kind === "landedCall") {
        const id = `p:${String(++node)}`
        expect(await stack.paintImage(person, deck, id, shaOf(each.image))).toMatchObject({ ok: true })
        painted.set(each.image, [...(painted.get(each.image) ?? []), id])
      } else if (kept.ok && kept.fresh && (painted.get(each.image) ?? []).length === 0)
        await dropMedia(stack.deck, deck, [shaOf(each.image)], person.email)
    } else if (each.kind === "unpaint") {
      const ids = painted.get(each.image) ?? []
      if (ids.length > 0)
        expect(
          (await stack.edit(person, deck, ids.map((id) => ({ node: id, prop: "parent", value: null })) as never)).ok,
        ).toBe(true)
      painted.delete(each.image)
    } else if (each.kind === "publish") {
      expect((await stack.post(templateRoutes.publish.path, { template }, person)).ok).toBe(true)
    } else if (each.kind === "use") {
      if (used.length >= 3) continue
      const made = await stack.post(templateRoutes.use.path, { template }, person)
      useAttempts += 1
      if (useAttempts > 5) expect(made.refusal).toBe("rate")
      else if (made.ok === true) used.push(made.deck as string)
      else expect(made.refusal).toBe("missing")
    } else if (each.kind === "deleteUsed") {
      const gone = used.shift()
      if (gone === undefined) continue
      await stack.post(deckRoutes.trash.path, { deck: gone }, person)
      expect((await stack.post(deckRoutes.delete.path, { decks: [gone] }, person)).deleted).toEqual([gone])
    } else if (each.kind === "drain") await drain()
    else await expire()
    const missing = [...(await held())].filter((key) => !stack.store.objects.has(key))
    expect(missing, `held but deleted after ${each.kind}`).toEqual([])
  }
  await expire()
  await drain()
  expect(stored().sort()).toEqual([...(await held())].sort())
}

it("never deletes a stored picture a deck or template still holds, and leaves no unheld picture behind", async () => {
  await fc.assert(fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 12 }), runSteps), {
    numRuns: 12,
    examples: [
      [[...Array.from({ length: 6 }, () => ({ kind: "use" as const })), { kind: "publish" }]],
      [[{ kind: "failedCall", image: 0 }, { kind: "landedCall", image: 0 }, { kind: "drain" }]],
      [
        [
          { kind: "landedCall", image: 1 },
          { kind: "publish" },
          { kind: "unpaint", image: 1 },
          { kind: "publish" },
          { kind: "landedCall", image: 1 },
          { kind: "publish" },
          { kind: "drain" },
          { kind: "use" },
        ],
      ],
    ],
  })
}, 120_000)

it("keeps a picture fetched again while the drain is deleting its queued copy", async () => {
  const person = await stack.person("racing")
  const deck = (await stack.deckOf(person)) as DeckId
  const kept = await keepMedia(stack.deck, deck, pictures[0]!, person.email, stack.store)
  expect(kept.ok).toBe(true)
  await dropMedia(stack.deck, deck, [shaOf(0)], person.email)
  let reached = () => {}
  let open = () => {}
  const deleting = new Promise<void>((resolve) => (reached = resolve))
  const opened = new Promise<void>((resolve) => (open = resolve))
  const real = stack.store.delete.bind(stack.store)
  const held = vi.spyOn(stack.store, "delete").mockImplementation(async (key) => {
    reached()
    await opened
    return real(key)
  })
  try {
    const drained = drainOriginals(stack.deck, stack.store, { owner: person.email })
    await deleting
    const fetched = keepMedia(stack.deck, deck, pictures[0]!, person.email, stack.store)
    await Promise.race([fetched, new Promise((resolve) => setTimeout(resolve, 300))])
    open()
    await Promise.all([drained, fetched])
  } finally {
    held.mockRestore()
  }
  const { rows } = await stack.admin.query<{ key: string }>("select key from deck.media where deck = $1", [deck])
  expect(rows.map((row) => stack.store.objects.has(row.key))).toEqual([true])
})
