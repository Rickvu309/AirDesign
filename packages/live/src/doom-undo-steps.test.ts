import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck.js"
import { memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const id = doom.nodeId
const [deckNode, row, slide, title, outer, inner, side] = [
  id("s:1"),
  id("s:2"),
  id("s:3"),
  id("s:4"),
  id("s:5"),
  id("s:6"),
  id("s:7"),
] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const words = (chars: string): doom.Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
})

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: title, prop: "type", value: "shape" },
    { node: title, prop: "parent", value: at(slide) },
    { node: title, prop: "text", value: words("Title") },
    { node: outer, prop: "type", value: "frame" },
    { node: outer, prop: "parent", value: at(slide) },
    { node: inner, prop: "type", value: "frame" },
    { node: inner, prop: "parent", value: at(outer) },
    { node: side, prop: "type", value: "frame" },
    { node: side, prop: "parent", value: at(slide) },
  ],
}

async function join(remote: ReturnType<typeof memoryDoomRemote>, client: string, how: "create" | "open") {
  let next = 0
  const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(remote, "steps", {
    once: () => `${client}-${(next += 1)}`,
    client,
    storage: memoryStorage(),
    pause: () => Promise.resolve(),
  })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  return opened.deck
}

const textOf = (view: doom.Doom) => (view.nodes.get(title) as { text?: doom.Text }).text?.chars
const parentOf = (view: doom.Doom, node: doom.NodeId) =>
  (view.nodes.get(node) as { parent?: { id: doom.NodeId } | null }).parent?.id

it("rebuilds a compact block undo after a second tab edits a cell", async () => {
  const shared = memoryDoomRemote(start)
  let received = () => {}
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    received = resolve
  })
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  const mine = await join(
    {
      ...shared,
      edit: async (body) => {
        if (body.edit.writes.some((write) => write.blockUndo === "discard")) {
          received()
          await released
        }
        return shared.edit(body)
      },
    },
    "a",
    "create",
  )
  const theirs = await join(shared, "b", "open")
  const block = id("s:8")
  const cell = id("s:9")
  const sibling = id("s:10")
  expect(
    mine.push([
      { node: block, prop: "type", value: "frame" },
      { node: block, prop: "parent", value: at(slide) },
      { node: block, prop: "origin", value: { block: "calendar-heat-map", props: {} } },
      { node: cell, prop: "type", value: "shape" },
      { node: cell, prop: "parent", value: at(block) },
      { node: cell, prop: "text", value: words("Original") },
      { node: sibling, prop: "type", value: "shape" },
      { node: sibling, prop: "parent", value: at(block) },
    ]).ok,
  ).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(mine.undo().ok).toBe(true)
  await held
  try {
    expect(theirs.push([{ node: cell, prop: "text", value: words("Tab B") }]).ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
  } finally {
    release()
  }
  expect(await mine.sync()).toEqual({ ok: true })
  expect(mine.notices()).toEqual([])
  expect(mine.server().nodes.get(cell)).toMatchObject({ parent: { id: block }, text: { chars: "Tab B" } })
  expect(doom.onDeck(mine.server().nodes, cell)).toBe(true)
  expect(mine.server().nodes.get(sibling)).toMatchObject({ parent: null })
  expect(mine.redo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  expect(mine.server().nodes.get(sibling)).toMatchObject({ parent: { id: block } })
})

describe("an undo the deck refuses", () => {
  it("keeps its step, so the undo works once the deck allows it", async () => {
    const shared = memoryDoomRemote(start)
    const mine = await join(shared, "a", "create")
    const theirs = await join(shared, "b", "open")
    const added = id("s:8")
    expect(
      mine.push([
        { node: added, prop: "type", value: "slide" },
        { node: added, prop: "parent", value: at(row) },
      ]).ok,
    ).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    await theirs.catchUp()
    expect(theirs.push([{ node: slide, prop: "parent", value: null }]).ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
    await mine.catchUp()
    expect(mine.undo()).toMatchObject({ ok: false, reason: "refused", refused: { refused: "last-slide" } })
    expect(theirs.undo().ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
    await mine.catchUp()
    expect(mine.undo().ok).toBe(true)
    expect(mine.view().nodes.get(added)).toMatchObject({ parent: null })
    expect(await mine.sync()).toEqual({ ok: true })
    expect(mine.server().nodes.get(added)).toMatchObject({ parent: null })
  })
})

describe("an undo that would put a frame inside itself", () => {
  it("leaves the frame where it is, as for a frame someone deleted, and the next undo goes on", async () => {
    const shared = memoryDoomRemote(start)
    const mine = await join(shared, "a", "create")
    const theirs = await join(shared, "b", "open")
    expect(mine.push([{ node: title, prop: "text", value: words("Typed") }]).ok).toBe(true)
    expect(mine.push([{ node: inner, prop: "parent", value: at(side) }]).ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    await theirs.catchUp()
    expect(theirs.push([{ node: outer, prop: "parent", value: at(inner) }]).ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
    await mine.catchUp()
    expect(mine.undo()).toEqual({ ok: false, reason: "nothing" })
    expect([parentOf(mine.view(), inner), parentOf(mine.view(), outer)]).toEqual([side, inner])
    expect(mine.undo().ok).toBe(true)
    expect(textOf(mine.view())).toBe("Title")
    expect(await mine.sync()).toEqual({ ok: true })
    expect(textOf(mine.server())).toBe("Title")
  })
})

describe("pushes that share a step", () => {
  it("undo as one step and redo to the last of them", async () => {
    const mine = await join(memoryDoomRemote(start), "a", "create")
    for (const chars of ["T", "Ty", "Typed"])
      expect(mine.push([{ node: title, prop: "text", value: words(chars) }], { step: "typing" }).ok).toBe(true)
    expect(mine.push([{ node: title, prop: "text", value: words("Again") }], { step: "next" }).ok).toBe(true)
    expect(mine.undo().ok).toBe(true)
    expect(textOf(mine.view())).toBe("Typed")
    expect(mine.undo().ok).toBe(true)
    expect(textOf(mine.view())).toBe("Title")
    expect(mine.undo()).toEqual({ ok: false, reason: "nothing" })
    expect(mine.redo().ok).toBe(true)
    expect(textOf(mine.view())).toBe("Typed")
    expect(await mine.sync()).toEqual({ ok: true })
    expect(textOf(mine.server())).toBe("Typed")
  })

  it("start a new step after an undo, even with the same key", async () => {
    const mine = await join(memoryDoomRemote(start), "a", "create")
    expect(mine.push([{ node: title, prop: "text", value: words("One") }], { step: "typing" }).ok).toBe(true)
    expect(mine.undo().ok).toBe(true)
    expect(mine.push([{ node: title, prop: "text", value: words("Two") }], { step: "typing" }).ok).toBe(true)
    expect(mine.push([{ node: title, prop: "text", value: words("Three") }], { step: "typing" }).ok).toBe(true)
    expect(mine.undo().ok).toBe(true)
    expect(textOf(mine.view())).toBe("Title")
    expect(mine.redo().ok).toBe(true)
    expect(textOf(mine.view())).toBe("Three")
  })
})
