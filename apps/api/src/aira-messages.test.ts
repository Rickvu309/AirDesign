import { randomBytes } from "node:crypto"
import { airaRoutes, countryHeader, doomRoutes, type ModelMessage } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { afterAll, beforeAll, expect, it } from "vitest"

import { Replay } from "./testing/aira-replay.js"
import { ask } from "./testing/harness.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"
import { airaMessages } from "./aira/aira.js"
import { airaSystems } from "./aira/aira-systems.js"

const messages: readonly ModelMessage[] = [{ role: "user", content: "Add a pricing part." }]
const replay = new Replay()
let stack: SharingStack
let owner: Person
let stranger: Person

beforeAll(async () => {
  stack = await sharingStack({
    aira: { on: true, key: "test-key", secret: "test-secret", transport: replay.transport, log: () => undefined },
  })
  owner = await stack.person("owner")
  stranger = await stack.person("stranger")
})

afterAll(async () => {
  await stack.close()
})

async function sentFor(product: Product, asker: Person) {
  const deck = `aira${product}${randomBytes(4).toString("hex")}`
  expect(await stack.post(doomRoutes.create.path, { deck, product }, owner)).toMatchObject({ ok: true })
  replay.play({ name: "turn.sse" })
  const body = { deck, messages }
  const reply = await ask(stack.base, "POST", airaRoutes.turn.path, body, asker.cookie, { [countryHeader]: "VN" })
  expect(reply.status).toBe(200)
  return { deck, call: replay.calls.at(-1)?.call }
}

it("tells Aira to call a page file's parts pages in every word the person reads", () => {
  const [first] = airaMessages("pageone", "page", [{ role: "user", content: "Make a poster." }])
  const [named, asked] = first!.content as readonly { readonly text: string }[]
  expect(named?.text).toMatch(/^The deck for this conversation is pageone\. /)
  expect(named?.text).toContain('call it a "file" and its parts "pages"')
  expect(named?.text).toContain('"Add the pricing page"')
  expect(asked?.text).toBe("Make a poster.")
})

it("tells Aira to say video, and never film, in every word the person reads", () => {
  const [first] = airaMessages("filmone", "motion", [{ role: "user", content: "Launch my app." }])
  const [named] = first!.content as readonly { readonly text: string }[]
  expect(named?.text).toContain('say "video" and "shots", never "film", "deck" or "slides"')
})

it("leaves a deck's first message as the one line it was", () => {
  expect(airaMessages("deckone", "deck", messages)).toEqual([
    {
      role: "user",
      content: [
        { type: "text", text: "The deck for this conversation is deckone." },
        { type: "text", text: "Add a pricing part." },
      ],
    },
  ])
})

it("reads the product from the saved file on each turn, and tells it only to people who can open the file", async () => {
  const page = await sentFor("page", owner)
  expect(page.call).toMatchObject({ system: airaSystems.page, messages: airaMessages(page.deck, "page", messages) })
  const deck = await sentFor("deck", owner)
  expect(deck.call).toMatchObject({ system: airaSystems.deck, messages: airaMessages(deck.deck, "deck", messages) })
  const closed = await sentFor("page", stranger)
  expect(closed.call).toMatchObject({ messages: airaMessages(closed.deck, "deck", messages) })
})
