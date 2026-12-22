import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const id = doom.nodeId
const [deckNode, row, slide, card] = [id("s:1"), id("s:2"), id("s:3"), id("s:4")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const words = (chars: string) => doom.textFromMarkdown(chars, "body")

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: card, prop: "type", value: "shape" },
    { node: card, prop: "parent", value: at(slide) },
    { node: card, prop: "text", value: words("First") },
  ],
}

const options = (client: string) => {
  let next = 0
  return { client, once: () => `${client}-${String((next += 1))}`, storage: memoryStorage() }
}

it("lands text saved again as soon as the refusal shows, since the deck already holds the edit that won", async () => {
  const shared = memoryDoomRemote(start)
  const made = await createDoomDeck(shared, "refused-retry", options("other"))
  const joined = await openDoomDeck(shared, "refused-retry", options("mine"))
  if (!made.ok || !joined.ok) throw new Error("the decks did not open")
  const [other, mine] = [made.deck, joined.deck]
  other.push([{ node: card, prop: "text", value: words("Theirs") }])
  expect(await other.sync()).toEqual({ ok: true })

  let again = false
  mine.subscribe(() => {
    if (again || mine.notices().length === 0) return
    again = true
    mine.push([{ node: card, prop: "text", value: words("Mine") }])
  })
  mine.push([{ node: card, prop: "text", value: words("Mine") }])
  expect(await mine.sync()).toEqual({ ok: true })
  expect(await mine.sync()).toEqual({ ok: true })

  expect(again).toBe(true)
  expect(mine.notices()).toHaveLength(1)
  await other.catchUp()
  expect(doom.propOf(other.view().nodes.get(card), "text")?.chars).toBe("Mine")
})
