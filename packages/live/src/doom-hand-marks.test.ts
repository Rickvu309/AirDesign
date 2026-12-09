import * as doom from "@airdesign/doom"
import { foldToJson, sharedFoldJson } from "@airdesign/doom/testing"
import { afterEach, beforeEach, expect, it } from "vitest"
import { installIndexedDb } from "./browser-fixtures.js"
import { deleteDatabase } from "./device.js"
import { deviceStorage } from "./doom-storage.js"
import { card, frame, nudge, start, tabs, title, typed, xOf } from "./testing/offline-tabs.js"

const mark = (node: doom.NodeId, field: string): doom.Write => ({ node, prop: `hand.${field}` as never, value: true })

const marks = {
  [frame]: { block: true },
  [title]: { fills: true, "text.chars": true },
  [card]: { "box.x": true },
}

const carrying: doom.Edit = {
  ...start,
  writes: [...start.writes, mark(frame, "block"), mark(title, "fills"), mark(title, "text.chars"), mark(card, "box.x")],
}

const marksOf = (view: doom.Doom) =>
  Object.fromEntries(
    [...view.nodes.values()].flatMap((node) => {
      const hand = doom.propOf(node, "hand")
      return hand === undefined ? [] : [[node.id, hand]]
    }),
  )

beforeEach(installIndexedDb)
afterEach(deleteDatabase)

it("opens a deck that carries marks in two tabs and keeps them through edits, undo, redo and an offline replay", async () => {
  const { cut, mine, theirs } = await tabs(carrying)
  expect(marksOf(mine.view())).toEqual(marks)
  expect(marksOf(theirs.view())).toEqual(marks)
  expect(mine.push(nudge(40)).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(xOf(theirs.view())).toBe(40)
  expect(mine.undo().ok).toBe(true)
  expect(mine.redo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  cut.off = true
  expect(mine.push(typed).ok).toBe(true)
  expect(mine.undo().ok).toBe(true)
  expect(theirs.push(nudge(80)).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  cut.off = false
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(mine.notices()).toEqual([])
  expect(xOf(mine.view())).toBe(80)
  expect(marksOf(mine.view())).toEqual(marks)
  expect(marksOf(theirs.view())).toEqual(marks)
  expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(mine.view()))
})

it("lands a mark cell from the tab and on the server, and refuses a whole map", async () => {
  const { mine, theirs, remote } = await tabs(carrying)
  expect(mine.push([mark(title, "strokes")]).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(doom.propOf(theirs.view().nodes.get(title), "hand")).toEqual({ ...marks[title], strokes: true })
  const answer = await remote.edit({
    deck: mine.deck,
    edit: { once: "map", author: { kind: "person", id: "a" }, writes: [{ node: title, prop: "hand", value: {} }] },
  })
  expect(answer).toMatchObject({ ok: false, refusal: "edit", refused: "shape" })
})

it("keeps a deck's marks on the device and reopens them exactly", async () => {
  const { mine } = await tabs(carrying)
  const storage = deviceStorage("marks")
  await storage.write({ fold: mine.view(), queue: [] })
  const read = await deviceStorage("marks").read()
  expect(JSON.stringify(foldToJson(read!.fold!))).toBe(JSON.stringify(foldToJson(mine.view())))
  expect(marksOf(read!.fold!)).toEqual(marks)
})
