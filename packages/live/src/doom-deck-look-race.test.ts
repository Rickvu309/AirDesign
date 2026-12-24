import * as doom from "@airdesign/doom"
import { sharedFoldJson } from "@airdesign/doom/testing"
import { placementRules, startRules, style, variablesOf } from "@airdesign/taste"
import { expect, it, vi } from "vitest"
import { card, deckNode, frame, start, tabs } from "./testing/offline-tabs.js"

const wide = { w: 1920, h: 1080, product: "deck" as const }
const standard = { w: 1440, h: 1080, product: "deck" as const }
const themeOf = (name: string) => style(name)!.theme
const clinical = themeOf("clinical")

const bound: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: clinical },
    ...doom.sizeWrites(deckNode, wide),
    { node: frame, prop: "radius", value: variablesOf(clinical, wide)["radius.card"] },
    {
      node: frame,
      prop: "box",
      value: {
        x: 0,
        y: 0,
        w: variablesOf(clinical, wide)["layout.region.body.w"],
        h: 50,
        rotation: 0,
        flipH: false,
        flipV: false,
      },
    },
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

const stale = (view: doom.Doom) => {
  const { theme, size, values } = doom.deckOf(view)
  return doom.staleBindings(view, variablesOf(theme, size, values))
}

async function landedAsAgent(
  remote: Awaited<ReturnType<typeof tabs>>["remote"],
  once: string,
  written: (fold: doom.Doom) => readonly doom.Write[],
) {
  const opened = await remote.open({ deck: "replay" })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  const author = { kind: "person", id: "agent" } as const
  const cells = written(opened.fold)
  const held = doom.applyEdit(opened.fold, { once, author, rev: doom.rev(opened.fold.rev + 1), writes: cells })
  if (doom.isRefusal(held)) throw new Error(JSON.stringify(held))
  const { theme, size, values } = doom.deckOf(held)
  const writes = [...cells, ...doom.reboundWrites(held, variablesOf(theme, size, values))]
  expect(await remote.edit({ deck: "replay", edit: { once, author, writes } })).toMatchObject({ ok: true })
}

const ownValues = (remote: Awaited<ReturnType<typeof tabs>>["remote"], values: Readonly<Record<string, number>>) =>
  landedAsAgent(remote, "own-values", () =>
    Object.entries(values).map(([name, value]) => ({ node: deckNode, prop: `values.${name}` as never, value })),
  )

const resized = (remote: Awaited<ReturnType<typeof tabs>>["remote"]) =>
  landedAsAgent(remote, "resized", (fold) => {
    const made = doom.intentWrites(fold, [{ op: "variables", size: { w: standard.w, h: standard.h } }], {
      mint: () => doom.nodeId("agent:1"),
      placement: placementRules,
      starts: startRules,
    })
    if ("refused" in made) throw new Error(JSON.stringify(made))
    return made.writes
  })

async function undone(mine: Tab, theirs: Tab, remote: Awaited<ReturnType<typeof tabs>>["remote"], kept = false) {
  const before = await remote.open({ deck: "replay" })
  if (!before.ok) throw new Error("no deck")
  expect(mine.undo()).toMatchObject(kept ? { ok: false, reason: "changed" } : { ok: true })
  await settle(mine, theirs)
  const after = await remote.open({ deck: "replay" })
  if (!after.ok) throw new Error("no deck")
  expect(stale(after.fold)).toEqual([])
  expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(after.fold))
  expect(sharedFoldJson(mine.view())).toEqual(sharedFoldJson(after.fold))
  expect(mine.notices()).toEqual([])
  return { before: before.fold, after: after.fold }
}

async function settle(mine: Tab, theirs: Tab) {
  expect(await mine.sync()).toEqual({ ok: true })
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  await theirs.catchUp()
  expect(await mine.sync()).toEqual({ ok: true })
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  await theirs.catchUp()
}

it.each(["before", "after"])(
  "ends every bound field at the deck's look when another tab's style switch lands %s a behind tab's style switch",
  async (order) => {
    const { cut, mine, theirs, remote } = await tabs(bound)
    cut.off = true
    look(mine, { op: "variables", theme: themeOf("consulting") })
    if (order === "before") {
      look(theirs, { op: "variables", theme: themeOf("editorial") })
      expect(await theirs.sync()).toEqual({ ok: true })
    }
    cut.off = false
    expect(await mine.sync()).toEqual({ ok: true })
    if (order === "after") {
      look(theirs, { op: "variables", theme: themeOf("editorial") })
      expect(await theirs.sync()).toEqual({ ok: true })
    }
    await settle(mine, theirs)
    const server = await remote.open({ deck: "replay" })
    if (!server.ok) throw new Error("no deck")
    expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(mine.view()))
    expect(sharedFoldJson(server.fold)).toEqual(sharedFoldJson(mine.view()))
    expect(stale(server.fold)).toEqual([])
    expect(mine.notices()).toEqual([])
    expect(theirs.notices()).toEqual([])
    const { after } = await undone(mine, theirs, remote, order === "after")
    expect(doom.deckOf(after).theme).toEqual(themeOf("editorial"))
  },
)

it.each(["before", "after"])(
  "ends every bound field at the deck's look when an agent's slide size change lands %s a behind tab's style switch",
  async (order) => {
    const { cut, mine, theirs, remote } = await tabs(bound)
    cut.off = true
    look(mine, { op: "variables", theme: themeOf("consulting") })
    if (order === "before") await resized(remote)
    cut.off = false
    expect(await mine.sync()).toEqual({ ok: true })
    if (order === "after") await resized(remote)
    await settle(mine, theirs)
    const server = await remote.open({ deck: "replay" })
    if (!server.ok) throw new Error("no deck")
    expect(doom.deckOf(server.fold).size).toEqual(standard)
    expect(stale(server.fold)).toEqual([])
    expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(server.fold))
    expect(sharedFoldJson(mine.view())).toEqual(sharedFoldJson(server.fold))
    const { after } = await undone(mine, theirs, remote)
    expect(doom.deckOf(after).size).toEqual(standard)
    expect(doom.deckOf(after).theme).toEqual(clinical)
  },
)

it.each(["before", "after"])(
  "keeps a deck's own value and every bound field at it when it lands %s a behind tab's style switch",
  async (order) => {
    const { cut, mine, theirs, remote } = await tabs(bound)
    cut.off = true
    look(mine, { op: "variables", theme: themeOf("neutral") })
    if (order === "before") await ownValues(remote, { "radius.card": 12 })
    cut.off = false
    expect(await mine.sync()).toEqual({ ok: true })
    if (order === "after") await ownValues(remote, { "radius.card": 12 })
    await settle(mine, theirs)
    const server = await remote.open({ deck: "replay" })
    if (!server.ok) throw new Error("no deck")
    expect(doom.deckOf(server.fold).values).toEqual({ "radius.card": 12 })
    expect(doom.propOf(server.fold.nodes.get(frame), "radius")).toBe(12)
    expect(doom.propOf(server.fold.nodes.get(frame), "bound")).toMatchObject({ radius: "radius.card" })
    expect(stale(server.fold)).toEqual([])
    expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(server.fold))
    expect(sharedFoldJson(mine.view())).toEqual(sharedFoldJson(server.fold))
    const { after } = await undone(mine, theirs, remote)
    expect(doom.deckOf(after).theme).toEqual(clinical)
    expect(doom.deckOf(after).values).toEqual({ "radius.card": 12 })
    expect(doom.propOf(after.nodes.get(frame), "radius")).toBe(12)
  },
)

it("sets and clears a deck's own value in a tab as one undo step, the other tab folds both without opening the deck again, and a whole map is refused", async () => {
  const { mine, theirs, remote } = await tabs(bound)
  const opens = vi.spyOn(remote, "open")
  const radius = (view: doom.Doom) => doom.propOf(view.nodes.get(frame), "radius")
  const styled = variablesOf(clinical, wide)["radius.card"]
  look(mine, { op: "variables", values: { "radius.card": 12 } })
  expect(radius(mine.view())).toBe(12)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(doom.deckOf(theirs.view()).values).toEqual({ "radius.card": 12 })
  expect(radius(theirs.view())).toBe(12)
  expect(mine.undo()).toMatchObject({ ok: true })
  expect(doom.deckOf(mine.view()).values).toBeUndefined()
  expect(radius(mine.view())).toBe(styled)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(doom.deckOf(theirs.view()).values).toBeUndefined()
  expect(radius(theirs.view())).toBe(styled)
  expect(stale(theirs.view())).toEqual([])
  expect(opens).not.toHaveBeenCalled()
  const whole = await remote.edit({
    deck: "replay",
    edit: {
      once: "whole",
      author: { kind: "person", id: "a" },
      writes: [{ node: deckNode, prop: "values" as never, value: { "radius.card": 12 } }],
    },
  })
  expect(whole).toMatchObject({ ok: false, refusal: "edit", refused: "shape" })
})

const raw: doom.Edit = { ...bound, writes: [...bound.writes, { node: card, prop: "radius", value: 8 }] }

it("heals only bound fields, leaving a layer's own radius as it was", async () => {
  const { cut, mine, theirs, remote } = await tabs(raw)
  cut.off = true
  look(mine, { op: "variables", theme: themeOf("consulting") })
  look(theirs, { op: "variables", theme: themeOf("editorial") })
  expect(await theirs.sync()).toEqual({ ok: true })
  cut.off = false
  await settle(mine, theirs)
  const server = await remote.open({ deck: "replay" })
  if (!server.ok) throw new Error("no deck")
  expect(doom.propOf(server.fold.nodes.get(frame), "radius")).toBe(
    variablesOf(themeOf("consulting"), wide)["radius.card"],
  )
  expect(doom.propOf(server.fold.nodes.get(card), "radius")).toBe(8)
  expect(stale(server.fold)).toEqual([])
})

it("leaves a hand write that lands before the heal as it was", async () => {
  const { cut, mine, theirs, remote, inFlight } = await tabs(raw)
  cut.off = true
  look(mine, { op: "variables", theme: themeOf("consulting") })
  look(theirs, { op: "variables", theme: themeOf("editorial") })
  expect(await theirs.sync()).toEqual({ ok: true })
  inFlight.before = async () => {
    inFlight.before = async () => {
      const held = await remote.open({ deck: "replay" })
      const base = held.ok ? held.fold.revs.get(frame)?.get("bound") : undefined
      if (base === undefined) throw new Error("no bound frame")
      const writes: readonly doom.Write[] = [
        { node: frame, prop: "radius", value: 7 },
        { node: frame, prop: "bound", value: { "box.w": "layout.region.body.w" }, base },
      ]
      const author = { kind: "person", id: "agent" } as const
      expect(await remote.edit({ deck: "replay", edit: { once: "hand", author, writes } })).toMatchObject({ ok: true })
    }
  }
  cut.off = false
  await settle(mine, theirs)
  const server = await remote.open({ deck: "replay" })
  if (!server.ok) throw new Error("no deck")
  expect(doom.propOf(server.fold.nodes.get(frame), "radius")).toBe(7)
  expect(doom.propOf(server.fold.nodes.get(frame), "bound")).toEqual({ "box.w": "layout.region.body.w" })
  expect(doom.propOf(server.fold.nodes.get(card), "radius")).toBe(8)
  expect(stale(server.fold)).toEqual([])
  expect(sharedFoldJson(mine.view())).toEqual(sharedFoldJson(server.fold))
  expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(server.fold))
})

it("keeps a bound width following the look when a tab undoes an agent's move after undoing the agent's own value it was made at", async () => {
  const { mine, theirs, remote } = await tabs(bound)
  const styled = variablesOf(clinical, wide)["layout.region.body.w"]
  const agentRun = (run: string): doom.Author => ({ kind: "agent", id: "aira", run })
  const opened = async () => {
    const read = await remote.open({ deck: "replay" })
    if (!read.ok) throw new Error("no deck")
    return read.fold
  }
  const cells = [{ node: deckNode, prop: "values.layout.region.body.w" as never, value: 1500 }]
  const held = doom.applyEdit(await opened(), {
    once: "probe",
    author: { kind: "person", id: "probe" },
    writes: cells,
    rev: doom.rev((await opened()).rev + 1),
  })
  if (doom.isRefusal(held)) throw new Error(JSON.stringify(held))
  const { theme, size, values } = doom.deckOf(held)
  const set = [...cells, ...doom.reboundWrites(held, variablesOf(theme, size, values))]
  expect(
    await remote.edit({ deck: "replay", edit: { once: "r1-1", author: agentRun("r1"), phase: "start", writes: set } }),
  ).toMatchObject({ ok: true })
  const box = doom.propOf((await opened()).nodes.get(frame), "box")!
  expect(box.w).toBe(1500)
  const moved = { node: frame, prop: "box" as const, value: { ...box, x: 50 } }
  expect(
    await remote.edit({
      deck: "replay",
      edit: { once: "r2-1", author: agentRun("r2"), phase: "start", writes: [moved] },
    }),
  ).toMatchObject({ ok: true })
  await settle(mine, theirs)
  expect((await mine.undoRun("r1")).ok).toBe(true)
  await settle(mine, theirs)
  expect(doom.propOf((await opened()).nodes.get(frame), "box")?.w).toBe(styled)
  expect((await mine.undoRun("r2")).ok).toBe(true)
  await settle(mine, theirs)
  const after = (await opened()).nodes.get(frame)
  expect(doom.propOf(after, "bound")?.["box.w"]).toBe("layout.region.body.w")
  expect(doom.propOf(after, "box")).toMatchObject({ x: 0, w: styled })
  expect(stale(await opened())).toEqual([])
})
