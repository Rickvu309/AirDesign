import * as doom from "@airdesign/doom"
import { sharedFoldJson } from "@airdesign/doom/testing"
import { placementRules, startRules, style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { openDoomDeck, createDoomDeck } from "./doom-deck-open.js"
import { type DoomRemote, memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { deckNode, frame, start } from "./testing/offline-tabs.js"

const wide = { w: 1920, h: 1080 }
const themeOf = (name: string) => style(name)!.theme
const clinical = themeOf("clinical")
const accent = variablesOf(clinical, wide)["part.slice.series.7"] as string
const red = [{ kind: "solid", color: { var: "negative" } }]

const opened: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: clinical },
    { node: deckNode, prop: "size", value: wide },
  ],
}

async function join(remote: DoomRemote, client: string, how: "create" | "open", storage = memoryStorage()) {
  let next = 0
  const made = await (how === "create" ? createDoomDeck : openDoomDeck)(remote, "replay", {
    once: () => `${client}-${(next += 1)}`,
    client,
    storage,
    pause: () => Promise.resolve(),
  })
  if (!made.ok) throw new Error(JSON.stringify(made))
  return made.deck
}

it("a fill the person set while the tab's heal was landing still lands after the page reloads before catching up", async () => {
  const remote = memoryDoomRemote(opened)
  const link = { down: false }
  let atHeal: (() => void) | undefined
  const reachable =
    <A extends unknown[], R>(call: (...args: A) => Promise<R>) =>
    async (...args: A) => {
      if (link.down) throw new TypeError("offline")
      return call(...args)
    }
  const edit: DoomRemote["edit"] = async (body) => {
    if (link.down) throw new TypeError("offline")
    const hook = body.edit.readBase === undefined ? undefined : atHeal
    if (hook === undefined) return remote.edit(body)
    atHeal = undefined
    hook()
    const answer = await remote.edit(body)
    link.down = true
    return answer
  }
  const storage = memoryStorage()
  const mine = await join(
    { ...remote, edit, since: reachable(remote.since), open: reachable(remote.open) },
    "a",
    "create",
    storage,
  )
  const theirs = await join(remote, "b", "open")
  link.down = true
  const made = doom.intentWrites(mine.view(), [{ op: "variables", theme: themeOf("neutral") }], {
    mint: mine.mint,
    placement: placementRules,
    starts: startRules,
  })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  expect(mine.push(made.writes).ok).toBe(true)
  expect(
    theirs.push([
      { node: frame, prop: "fills", value: [{ kind: "solid", color: accent }] },
      { node: frame, prop: "bound", value: { "fills.0.color": "part.slice.series.7" } },
    ]).ok,
  ).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  link.down = false
  let pushed = false
  atHeal = () => {
    pushed = mine.push([{ node: frame, prop: "fills", value: red }]).ok
  }
  await mine.sync()
  expect(pushed).toBe(true)
  expect(mine.pending()).toHaveLength(1)
  link.down = false
  const reopened = await join(remote, "c", "open", storage)
  expect(reopened.pending()).toHaveLength(1)
  expect(await reopened.sync()).toEqual({ ok: true })
  await reopened.catchUp()
  const server = await remote.open({ deck: "replay" })
  if (!server.ok) throw new Error("no deck")
  expect(doom.propOf(server.fold.nodes.get(frame), "fills")).toEqual(red)
  expect(reopened.status().kind).not.toBe("failing")
  expect(reopened.notices()).toEqual([])
  expect(sharedFoldJson(reopened.view())).toEqual(sharedFoldJson(server.fold))
})
