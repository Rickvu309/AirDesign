import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import type { Pushed } from "./doom-deck-types.js"
import { memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const id = doom.nodeId
const [deckNode, row, slide, pose, picture, other] = [
  id("s:1"),
  id("s:2"),
  id("s:3"),
  id("s:4"),
  id("s:5"),
  id("s:6"),
] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    ...[pose, picture, other].flatMap((node): doom.Write[] => [
      { node, prop: "type", value: "frame" },
      { node, prop: "parent", value: at(slide) },
      { node, prop: "name", value: "before" },
    ]),
  ],
}

async function join(
  remote: ReturnType<typeof memoryDoomRemote>,
  client: string,
  how: "create" | "open",
  storage = memoryStorage(),
) {
  let next = 0
  const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(remote, "follows", {
    once: () => `${client}-${(next += 1)}`,
    client,
    storage,
    pause: () => Promise.resolve(),
  })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  return opened.deck
}

const named = (view: doom.Doom, node: doom.NodeId) => doom.propOf(view.nodes.get(node), "name")
const names = (view: doom.Doom) => [pose, picture, other].map((node) => named(view, node))
const rename = (view: doom.Doom, node: doom.NodeId, value: string): doom.Write => {
  const base = view.revs.get(node)?.get("name")
  return { node, prop: "name", value, ...(base === undefined ? {} : { base }) }
}

function sent(pushed: Pushed) {
  if (!pushed.ok || !("once" in pushed)) throw new Error(JSON.stringify(pushed))
  return pushed.once
}

it("an edit that follows a turn joins that turn's undo step, under a later nudge", async () => {
  const deck = await join(memoryDoomRemote(start), "a", "create")
  const turned = sent(deck.push([rename(deck.view(), pose, "turned")]))
  deck.push([rename(deck.view(), other, "nudged")])
  deck.push([rename(deck.view(), picture, "drawn")], { follows: turned })
  expect(names(deck.view())).toEqual(["turned", "drawn", "nudged"])
  expect(deck.undo()).toMatchObject({ ok: true })
  expect(names(deck.view())).toEqual(["turned", "drawn", "before"])
  expect(deck.undo()).toMatchObject({ ok: true })
  expect(names(deck.view())).toEqual(["before", "before", "before"])
  expect(deck.undo()).toMatchObject({ ok: false, reason: "nothing" })
  expect(deck.redo()).toMatchObject({ ok: true })
  expect(names(deck.view())).toEqual(["turned", "drawn", "before"])
  await deck.sync()
  expect(deck.pending()).toEqual([])
})

it("an edit that follows keeps the redo the person can still press", async () => {
  const deck = await join(memoryDoomRemote(start), "a", "create")
  const turned = sent(deck.push([rename(deck.view(), pose, "turned")]))
  deck.push([rename(deck.view(), other, "nudged")])
  expect(deck.undo()).toMatchObject({ ok: true })
  deck.push([rename(deck.view(), picture, "drawn")], { follows: turned })
  expect(deck.redo()).toMatchObject({ ok: true })
  expect(names(deck.view())).toEqual(["turned", "drawn", "nudged"])
})

it("a following edit another tab overtook is dropped without a notice, and the turn stays", async () => {
  const remote = memoryDoomRemote(start)
  const deck = await join(remote, "a", "create")
  const second = await join(remote, "b", "open")
  const turned = sent(deck.push([rename(deck.view(), pose, "turned")]))
  await deck.sync()
  await second.catchUp()
  const drawn = rename(deck.view(), picture, "drawn")
  second.push([rename(second.view(), picture, "theirs")])
  await second.sync()
  deck.push([drawn], { follows: turned })
  await deck.sync()
  await deck.catchUp()
  expect(deck.pending()).toEqual([])
  expect(deck.notices()).toEqual([])
  expect(names(deck.view())).toEqual(["turned", "theirs", "before"])
})

it("an edit that follows an undo joins the step the redo puts back", async () => {
  const deck = await join(memoryDoomRemote(start), "a", "create")
  deck.push([rename(deck.view(), pose, "turned"), rename(deck.view(), picture, "waits")])
  const undone = deck.undo()
  if (!undone.ok) throw new Error(JSON.stringify(undone))
  deck.push([rename(deck.view(), picture, "drawn")], { follows: undone.once })
  expect(deck.redo()).toMatchObject({ ok: true })
  expect(names(deck.view())).toEqual(["turned", "waits", "before"])
  expect(deck.undo()).toMatchObject({ ok: true })
  expect(names(deck.view())).toEqual(["before", "drawn", "before"])
})

it("a turn and the picture that follows it, both saved offline, land once each after a reload", async () => {
  const remote = memoryDoomRemote(start)
  await (await join(remote, "a", "create")).sync()
  let online = false
  const flaky = {
    ...remote,
    edit: (body: Parameters<typeof remote.edit>[0]) =>
      online ? remote.edit(body) : Promise.reject(new TypeError("offline")),
  }
  const storage = memoryStorage()
  const deck = await join(flaky, "b", "open", storage)
  const turned = sent(deck.push([rename(deck.view(), pose, "turned")]))
  deck.push([rename(deck.view(), picture, "drawn")], { follows: turned })
  await deck.sync()
  expect(deck.pending()).toHaveLength(2)
  online = true
  const again = await join(flaky, "b", "open", storage)
  await again.sync()
  const stored = await remote.open({ deck: "follows" })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  expect(names(stored.fold)).toEqual(["turned", "drawn", "before"])
  expect([...stored.fold.onces.keys()].filter((once) => once.startsWith("b-"))).toEqual(["b-1", "b-2"])
})
