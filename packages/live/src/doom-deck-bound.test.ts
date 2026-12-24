import * as doom from "@airdesign/doom"
import { sharedFoldJson } from "@airdesign/doom/testing"
import { style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { deckNode, frame, nudge, start, tabs } from "./testing/offline-tabs.js"

const neutral = style("neutral")!.theme
const consulting = style("consulting")!.theme
const wide = { w: 1920, h: 1080, product: "deck" as const }
const radiusIn = (theme: doom.Theme) => variablesOf(theme, wide)["radius.card"]

const bound: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: neutral },
    ...doom.sizeWrites(deckNode, wide),
    { node: frame, prop: "radius", value: radiusIn(neutral) },
    { node: frame, prop: "bound", value: { radius: "radius.card" } },
  ],
}

const radiusOf = (view: doom.Doom) => doom.propOf(view.nodes.get(frame), "radius")
const stale = (view: doom.Doom) => {
  const { theme, size } = doom.deckOf(view)
  return doom.staleBindings(view, variablesOf(theme, size))
}
const restyle: readonly doom.Write[] = [{ node: deckNode, prop: "theme", value: consulting }]

it("replays a style switch made offline over another tab's edit, and both tabs hold the new values", async () => {
  const { cut, mine, theirs } = await tabs(bound)
  expect(radiusIn(neutral)).not.toBe(radiusIn(consulting))
  cut.off = true
  expect(mine.push(restyle).ok).toBe(true)
  expect(radiusOf(mine.view())).toBe(radiusIn(consulting))
  expect(theirs.push(nudge(40)).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  cut.off = false
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(mine.notices()).toEqual([])
  expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(mine.view()))
  expect(radiusOf(theirs.view())).toBe(radiusIn(consulting))
  expect(stale(theirs.view())).toEqual([])
})

it("takes a style switch back in one undo for both tabs, binding kept", async () => {
  const { mine, theirs } = await tabs(bound)
  expect(mine.push(restyle).ok).toBe(true)
  expect(mine.undo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(radiusOf(theirs.view())).toBe(radiusIn(neutral))
  expect(doom.propOf(theirs.view().nodes.get(frame), "bound")).toEqual({ radius: "radius.card" })
  expect(stale(theirs.view())).toEqual([])
  expect(mine.redo().ok).toBe(true)
  expect(radiusOf(mine.view())).toBe(radiusIn(consulting))
})
