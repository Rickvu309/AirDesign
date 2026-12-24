import * as doom from "@airdesign/doom"
import { sharedFoldJson } from "@airdesign/doom/testing"
import { placementRules, startRules, style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { card, deckNode, frame, start, tabs } from "./testing/offline-tabs.js"

const wide = { w: 1920, h: 1080, product: "deck" as const }
const themeOf = (name: string) => style(name)!.theme
const clinical = themeOf("clinical")

const bound: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: clinical },
    ...doom.sizeWrites(deckNode, wide),
    { node: frame, prop: "radius", value: variablesOf(clinical, wide)["radius.card"] },
    { node: frame, prop: "bound", value: { radius: "radius.card" } },
  ],
}

it("heals a field bound behind a style switch while another writer keeps landing edits first, with no other tab open", async () => {
  const { cut, mine, theirs, remote, inFlight } = await tabs(bound)
  const look = (tab: typeof mine, name: string) => {
    const made = doom.intentWrites(tab.view(), [{ op: "variables", theme: themeOf(name) }], {
      mint: tab.mint,
      placement: placementRules,
      starts: startRules,
    })
    if ("refused" in made) throw new Error(JSON.stringify(made))
    expect(tab.push(made.writes).ok).toBe(true)
  }
  cut.off = true
  look(mine, "neutral")
  expect(
    theirs.push([
      { node: card, prop: "radius", value: variablesOf(clinical, wide)["radius.card"] },
      { node: card, prop: "bound", value: { radius: "radius.card" } },
    ]).ok,
  ).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  let landed = 0
  const author = { kind: "person", id: "agent" } as const
  const busy = async () => {
    landed += 1
    const writes = [{ node: card, prop: "name" as const, value: `Busy ${String(landed)}` }]
    expect(
      await remote.edit({ deck: "replay", edit: { once: `busy-${String(landed)}`, author, writes } }),
    ).toMatchObject({ ok: true })
    if (landed < 6) inFlight.before = busy
  }
  inFlight.before = busy
  cut.off = false
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(await mine.sync()).toEqual({ ok: true })
  const server = await remote.open({ deck: "replay" })
  if (!server.ok) throw new Error("no deck")
  const { theme, size, values } = doom.deckOf(server.fold)
  expect(doom.staleBindings(server.fold, variablesOf(theme, size, values))).toEqual([])
  expect(landed).toBe(6)
  expect(sharedFoldJson(mine.view())).toEqual(sharedFoldJson(server.fold))
  expect(mine.notices()).toEqual([])
})
