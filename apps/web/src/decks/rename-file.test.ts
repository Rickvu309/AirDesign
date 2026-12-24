import { deckNode, type Edit, type NodeId } from "@airdesign/doom"
import { memoryDoomRemote, memoryStorage, openDoomDeck, type DoomRemote } from "@airdesign/live"
import { expect, it } from "vitest"
import { createRenamer, saveName } from "./rename-file"

const root = "s:1" as NodeId

const start: Edit = {
  once: "start",
  author: { kind: "person", id: "me" },
  writes: [
    { node: root, prop: "type", value: "deck" },
    { node: root, prop: "name", value: "First" },
  ],
}

function slowSaves() {
  const asked: { readonly name: string; readonly answer: (ok: boolean) => void }[] = []
  const save = (_: string, name: string) =>
    new Promise<boolean>((resolve) => {
      asked.push({ name, answer: resolve })
    })
  const answer = async (ok: boolean) => {
    await expect.poll(() => asked.length).toBeGreaterThan(0)
    asked.shift()?.answer(ok)
  }
  return { asked, save, answer }
}

it("saves one name of a file at a time, and the last one typed wins", async () => {
  const { asked, save, answer } = slowSaves()
  const rename = createRenamer(save)
  const one = rename("deck", "One", "First")
  await expect.poll(() => asked.length).toBe(1)
  const two = rename("deck", "Two", "One")
  const three = rename("deck", "Three", "Two")
  expect(asked.map(({ name }) => name)).toEqual(["One"])
  await answer(true)
  await expect.poll(() => asked.map(({ name }) => name)).toEqual(["Three"])
  await answer(true)
  expect(await Promise.all([one, two, three])).toEqual([undefined, undefined, { ok: true, saved: "Three" }])
})

it("goes back to the last saved name when two renames in a row fail", async () => {
  const { asked, save, answer } = slowSaves()
  const rename = createRenamer(save)
  const one = rename("deck", "One", "First")
  await expect.poll(() => asked.length).toBe(1)
  const two = rename("deck", "Two", "One")
  await answer(false)
  await answer(false)
  expect(await one).toBeUndefined()
  expect(await two).toEqual({ ok: false, saved: "First" })
})

it("sends a name that still waits on the device first, so it cannot undo the new one", async () => {
  const remote = memoryDoomRemote(start)
  await remote.create({ deck: "deck-one" })
  let down = true
  const flaky: DoomRemote = {
    ...remote,
    edit: (body) => (down ? Promise.reject(new TypeError("offline")) : remote.edit(body)),
  }
  const device = memoryStorage()
  const editor = await openDoomDeck(flaky, "deck-one", { storage: device })
  if (!editor.ok) throw new Error(editor.refusal)
  editor.deck.push([{ node: root, prop: "name", value: "From the editor" }])
  expect((await editor.deck.sync()).ok).toBe(false)
  expect(await saveName("deck-one", "From the page", flaky, device)).toBe(false)
  down = false
  expect(await saveName("deck-one", "From the page", flaky, device)).toBe(true)
  const later = await openDoomDeck(remote, "deck-one", { storage: device })
  if (!later.ok) throw new Error(later.refusal)
  await later.deck.sync()
  const now = await remote.open({ deck: "deck-one" })
  expect(now.ok && deckNode(now.fold)?.name).toBe("From the page")
})
