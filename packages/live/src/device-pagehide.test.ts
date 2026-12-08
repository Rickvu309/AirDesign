import * as doom from "@airdesign/doom"
import { afterEach, beforeEach, expect, it } from "vitest"
import { installIndexedDb } from "./browser-fixtures.js"
import { deleteDatabase } from "./device.js"
import { createDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote } from "./doom-remote.js"
import { deviceStorage } from "./doom-storage.js"
import { slowStore } from "./testing/browser-shelf.js"

const slow = slowStore()

const edit = (once: string): doom.Edit => ({
  once,
  author: { kind: "person", id: "pagehide" },
  writes: [{ node: doom.nodeId("p:1"), prop: "name", value: once }],
})

async function sameTask() {
  for (let round = 0; round < 50; round += 1) await Promise.resolve()
}

beforeEach(() => {
  installIndexedDb(slow)
})

afterEach(async () => {
  slow.drop()
  await deleteDatabase()
})

it("keeps a journal write the page started just before it went away", async () => {
  await deviceStorage("deck").write({ queue: [{ edit: edit("first"), after: [null] }] })
  slow.hold()
  void deviceStorage("deck")
    .write({
      queue: [
        { edit: edit("first"), after: [null] },
        { edit: edit("last"), after: [null] },
      ],
    })
    .catch(() => undefined)
  await sameTask()
  slow.drop()
  const kept = await deviceStorage("deck").read()
  expect(kept?.queue.map((each) => each.edit.once)).toEqual(["first", "last"])
})

it("keeps an edit pushed on pagehide in the device queue when the page goes away in the same task", async () => {
  const at = { id: doom.nodeId("p:1"), at: doom.orderKeyBetween(null, null) }
  const remote = memoryDoomRemote({
    once: "start",
    author: { kind: "person", id: "start" },
    writes: [
      { node: doom.nodeId("p:1"), prop: "type", value: "deck" },
      { node: doom.nodeId("p:2"), prop: "type", value: "slideRow" },
      { node: doom.nodeId("p:2"), prop: "parent", value: at },
    ],
  })
  const unanswered = { ...remote, edit: () => new Promise<never>(() => undefined) }
  const made = await createDoomDeck(unanswered, "pagehide", { once: () => "hidden", pause: () => Promise.resolve() })
  if (!made.ok) throw new Error(JSON.stringify(made))
  await new Promise((done) => setTimeout(done, 0))
  slow.hold()
  expect(made.deck.push([{ node: doom.nodeId("p:1"), prop: "name", value: "Typed" }]).ok).toBe(true)
  await sameTask()
  slow.drop()
  const kept = await deviceStorage("pagehide").read()
  expect(kept?.queue.map((each) => each.edit.once)).toContain("hidden")
})

it("keeps an edit pushed on pagehide behind a journal write still in flight", async () => {
  const at = { id: doom.nodeId("p:1"), at: doom.orderKeyBetween(null, null) }
  const remote = memoryDoomRemote({
    once: "start",
    author: { kind: "person", id: "start" },
    writes: [
      { node: doom.nodeId("p:1"), prop: "type", value: "deck" },
      { node: doom.nodeId("p:2"), prop: "type", value: "slideRow" },
      { node: doom.nodeId("p:2"), prop: "parent", value: at },
    ],
  })
  const unanswered = { ...remote, edit: () => new Promise<never>(() => undefined) }
  let count = 0
  const made = await createDoomDeck(unanswered, "behind", {
    once: () => `typed-${(count += 1)}`,
    pause: () => Promise.resolve(),
  })
  if (!made.ok) throw new Error(JSON.stringify(made))
  await new Promise((done) => setTimeout(done, 0))
  slow.hold()
  const first = made.deck.push([{ node: doom.nodeId("p:1"), prop: "name", value: "Typed" }])
  await sameTask()
  const second = made.deck.push([{ node: doom.nodeId("p:2"), prop: "name", value: "Typed more" }])
  await sameTask()
  slow.drop()
  const kept = await deviceStorage("behind").read()
  if (!first.ok || !second.ok || !("once" in first) || !("once" in second)) throw new Error("not pushed")
  expect(kept?.queue.map((each) => each.edit.once)).toEqual([first.once, second.once])
})
