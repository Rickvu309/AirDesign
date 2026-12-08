import * as doom from "@airdesign/doom"
import { sharedFoldJson } from "@airdesign/doom/testing"
import { style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { deckNode, frame, start, tabs } from "./testing/offline-tabs.js"

const neutral = style("neutral")!.theme
const wide = { w: 1920, h: 1080 }
const card = variablesOf(neutral, wide)["radius.card"] as number

const styled: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: neutral },
    { node: deckNode, prop: "size", value: wide },
  ],
}
const bound: doom.Edit = {
  ...styled,
  writes: [
    ...styled.writes,
    { node: frame, prop: "radius", value: card },
    { node: frame, prop: "bound", value: { radius: "radius.card" } },
  ],
}

const shown = (view: doom.Doom) => ({
  radius: doom.propOf(view.nodes.get(frame), "radius"),
  bound: doom.propOf(view.nodes.get(frame), "bound"),
})
const stale = (view: doom.Doom) => {
  const { theme, size } = doom.deckOf(view)
  return doom.staleBindings(view, variablesOf(theme, size))
}
const radius = (value: number): readonly doom.Write[] => [{ node: frame, prop: "radius", value }]
const bindRadius: readonly doom.Write[] = [
  { node: frame, prop: "radius", value: card },
  { node: frame, prop: "bound", value: { radius: "radius.card" } },
]

it.each(["before", "after"])(
  "keeps a radius set offline over a binding another tab made %s it reached the deck, and shows no stale binding",
  async (order) => {
    const { cut, mine, theirs } = await tabs(styled)
    cut.off = true
    expect(mine.push(radius(4)).ok).toBe(true)
    if (order === "before") expect(theirs.push(bindRadius).ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
    cut.off = false
    expect(await mine.sync()).toEqual({ ok: true })
    if (order === "after") expect(theirs.push(bindRadius).ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
    await mine.catchUp()
    await theirs.catchUp()
    expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(mine.view()))
    expect(shown(theirs.view())).toEqual(
      order === "before" ? { radius: 4, bound: undefined } : { radius: card, bound: { radius: "radius.card" } },
    )
    expect(stale(theirs.view())).toEqual([])
  },
)

it("leaves a radius another tab set after this tab's own unbinding edit when this tab undoes that edit", async () => {
  const { mine, theirs } = await tabs(bound)
  expect(mine.push(radius(4)).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(shown(theirs.view())).toEqual({ radius: 4, bound: undefined })
  expect(theirs.push(radius(8)).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  mine.undo()
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(mine.view()))
  expect(shown(theirs.view())).toEqual({ radius: 8, bound: undefined })
  expect(stale(theirs.view())).toEqual([])
})

it("keeps a binding another tab changed when a tab that was behind unbinds a different field of the same layer", async () => {
  const vars = variablesOf(neutral, wide)
  const body = vars["layout.region.body.w"] as number
  const small = vars["radius.small"] as number
  const twoBound: doom.Edit = {
    ...styled,
    writes: [
      ...styled.writes,
      { node: frame, prop: "radius", value: card },
      { node: frame, prop: "box", value: { x: 0, y: 0, w: body, h: 50, rotation: 0, flipH: false, flipV: false } },
      { node: frame, prop: "bound", value: { radius: "radius.card", "box.w": "layout.region.body.w" } },
    ],
  }
  const { cut, mine, theirs } = await tabs(twoBound)
  cut.off = true
  const box = { x: 0, y: 0, w: 300, h: 50, rotation: 0, flipH: false, flipV: false }
  expect(mine.push([{ node: frame, prop: "box", value: box }]).ok).toBe(true)
  expect(doom.propOf(mine.view().nodes.get(frame), "bound")).toEqual({ radius: "radius.card" })
  expect(
    theirs.push([
      { node: frame, prop: "radius", value: small },
      { node: frame, prop: "bound", value: { radius: "radius.small", "box.w": "layout.region.body.w" } },
    ]).ok,
  ).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  cut.off = false
  await mine.sync()
  await mine.catchUp()
  await theirs.catchUp()
  expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(mine.view()))
  expect(doom.propOf(theirs.view().nodes.get(frame), "bound")).toEqual({ radius: "radius.small" })
  expect(doom.propOf(theirs.view().nodes.get(frame), "box")?.w).toBe(300)
  expect(mine.notices()).toEqual([])
  expect(stale(theirs.view())).toEqual([])
})

it("lands a value and its unbinding from a tab that names no base, as a tab opened before this change sends them", async () => {
  const { remote, mine, theirs } = await tabs(bound)
  const older: doom.Edit = {
    once: "older-1",
    author: { kind: "person", id: "older" },
    writes: [
      { node: frame, prop: "radius", value: 4 },
      { node: frame, prop: "bound", value: null },
    ],
  }
  expect(await remote.edit({ deck: "replay", edit: older })).toMatchObject({ ok: true })
  await theirs.catchUp()
  await mine.catchUp()
  expect(shown(theirs.view())).toEqual({ radius: 4, bound: undefined })
  expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(mine.view()))
})
