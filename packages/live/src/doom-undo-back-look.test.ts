import * as doom from "@airdesign/doom"
import { sharedFoldJson } from "@airdesign/doom/testing"
import { placementRules, startRules, style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { deckNode, frame, nudge, start, tabs } from "./testing/offline-tabs.js"

const wide = { w: 1920, h: 1080, product: "deck" as const }
const themeOf = (name: string) => style(name)!.theme
const clinical = themeOf("clinical")
const box = {
  x: 0,
  y: 0,
  w: variablesOf(clinical, wide)["layout.region.body.w"],
  h: 50,
  rotation: 0,
  flipH: false,
  flipV: false,
}
const bound: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: clinical },
    ...doom.sizeWrites(deckNode, wide),
    { node: frame, prop: "radius", value: variablesOf(clinical, wide)["radius.card"] },
    { node: frame, prop: "box", value: box },
    { node: frame, prop: "bound", value: { radius: "radius.card", "box.w": "layout.region.body.w" } },
  ],
}

type Tab = Awaited<ReturnType<typeof tabs>>["mine"]
const look = (tab: Tab, intent: doom.Intent) => {
  const made = doom.intentWrites(tab.view(), [intent], {
    mint: tab.mint,
    placement: placementRules,
    starts: startRules,
  })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  expect(tab.push(made.writes).ok).toBe(true)
}

it.each([false, true])(
  "brings a deleted card back bound and in the new style when its undo waits offline across a style switch (another edit after: %s)",
  async (otherEdit) => {
    const { cut, mine, theirs, remote } = await tabs(bound)
    expect(mine.push([{ node: frame, prop: "parent", value: null }, ...nudge(10)]).ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    await theirs.catchUp()
    look(theirs, { op: "variables", theme: themeOf("editorial") })
    expect(await theirs.sync()).toEqual({ ok: true })
    await mine.catchUp()
    cut.off = true
    expect(mine.undo().ok).toBe(true)
    if (otherEdit) {
      expect(theirs.push(nudge(50)).ok).toBe(true)
      expect(await theirs.sync()).toEqual({ ok: true })
    }
    cut.off = false
    for (let i = 0; i < 3; i += 1) {
      expect(await mine.sync()).toEqual({ ok: true })
      await theirs.catchUp()
      await mine.catchUp()
    }
    const server = await remote.open({ deck: "replay" })
    if (!server.ok) throw new Error("no deck")
    const node = server.fold.nodes.get(frame)
    expect(doom.parentOf(node)).not.toBeNull()
    expect(doom.propOf(node, "bound")).toEqual({ radius: "radius.card", "box.w": "layout.region.body.w" })
    expect(doom.propOf(node, "radius")).toBe(variablesOf(themeOf("editorial"), wide)["radius.card"])
    expect(sharedFoldJson(mine.view())).toEqual(sharedFoldJson(server.fold))
  },
)
