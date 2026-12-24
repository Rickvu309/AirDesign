import * as doom from "@airdesign/doom"
import { starts, testTheme } from "@airdesign/doom/testing"
import { style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const wide = { w: 1920, h: 1080, product: "deck" as const }
const card = `insert({ parent: get().slides[0], kind: "frame", layout: "row", radius: "{radius.card}", gap: "{gap.group}", strokeWidth: "{stroke.thin}", stroke: "text", box: { x: "{layout.margin.side}", y: 280, w: "{layout.region.body.w}", h: 400 } })`
const bound = {
  radius: "radius.card",
  "layout.gap": "gap.group",
  "stroke.weight": "stroke.thin",
  "box.x": "layout.margin.side",
  "box.w": "layout.region.body.w",
}

function agent() {
  const host = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `back-${String(++calls)}` }
  const call = (tool: string, args: Record<string, unknown>) => {
    session.once = `call-${String(++calls)}`
    return callTool(tool, args, session, host)
  }
  return {
    host,
    execute: (script: string, deck?: unknown) =>
      call("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }),
    undo: (deck: unknown, runId: unknown) => call("airdesign_undo_run", { deck, runId }),
    saved: () => [...host.decks.values()][0]!,
  }
}

const lookOf = (fold: doom.Doom, id: doom.NodeId) => {
  const node = fold.nodes.get(id)
  const layout = doom.propOf(node, "layout")
  return {
    radius: doom.propOf(node, "radius"),
    gap: layout !== undefined && "gap" in layout ? layout.gap : undefined,
    weight: doom.propOf(node, "stroke")?.weight,
    bound: doom.propOf(node, "bound"),
  }
}

const styled = (name: string) => {
  const values = variablesOf(style(name)!.theme, wide)
  return { radius: values["radius.card"], gap: values["gap.group"], weight: values["stroke.thin"], bound }
}

const measure = doom.measureWith({})

function restyle(by: ReturnType<typeof agent>, deck: unknown, name: string) {
  const fold = by.host.decks.get(deck as never)!
  const landing = doom.land(fold, [{ node: doom.deckNode(fold)!.id, prop: "theme", value: style(name)!.theme }], {
    author: { kind: "person", id: "tab" },
    once: `style-${name}-${String(fold.rev)}`,
    measure,
    starts,
    variables: variablesOf,
  })
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  by.host.decks.set(deck as never, landing.after)
}

const stale = (fold: doom.Doom) => {
  const { theme, size, values } = doom.deckOf(fold)
  return doom.staleBindings(fold, variablesOf(theme, size, values))
}

it("brings a card back in the deck's style and still bound when an agent's delete is undone after a style switch", async () => {
  const by = agent()
  const { deck } = (await by.execute("createDeck()")).fields
  restyle(by, deck, "consulting")
  const id = (await by.execute(`const id = ${card}; id`, deck)).fields.result as doom.NodeId
  expect(styled("consulting").radius).not.toBe(styled("house").radius)
  const deleted = await by.execute(`remove({ targets: ["${id}"] })`, deck)
  expect(deleted.fields).toMatchObject({ ok: true })
  expect((await by.execute('variables({ style: "house" })', deck)).fields).toMatchObject({ ok: true })
  const undone = await by.undo(deck, deleted.fields.runId)
  expect(undone.fields).toMatchObject({ ok: true })
  expect(doom.parentOf(by.saved().nodes.get(id))).not.toBeNull()
  expect(lookOf(by.saved(), id)).toEqual(styled("house"))
  expect(stale(by.saved())).toEqual([])
  restyle(by, deck, "consulting")
  expect(lookOf(by.saved(), id)).toEqual(styled("consulting"))
})

it("brings back hand-set fields as set and unbound, and takes the deck's own values over the style", async () => {
  const by = agent()
  const { deck } = (await by.execute("createDeck()")).fields
  restyle(by, deck, "consulting")
  const id = (await by.execute(`const id = ${card}; id`, deck)).fields.result as doom.NodeId
  expect((await by.execute(`update({ target: "${id}", radius: 7 })`, deck)).fields).toMatchObject({ ok: true })
  const deleted = await by.execute(`remove({ targets: ["${id}"] })`, deck)
  expect((await by.execute('variables({ style: "house" })', deck)).fields).toMatchObject({ ok: true })
  const fold = by.saved()
  const deckId = doom.deckNode(fold)!.id
  const author = { kind: "person", id: "tab" } as const
  const writes = [{ node: deckId, prop: "values.gap.group" as never, value: 40 }]
  const valued = doom.applyEdit(fold, { once: "own-gap", author, rev: doom.rev(fold.rev + 1), writes })
  if (doom.isRefusal(valued)) throw new Error(JSON.stringify(valued))
  by.host.decks.set(deck as never, valued)
  expect((await by.undo(deck, deleted.fields.runId)).fields).toMatchObject({ ok: true })
  const { radius: _, ...rest } = bound
  expect(lookOf(by.saved(), id)).toEqual({ ...styled("house"), radius: 7, gap: 40, bound: rest })
  expect(stale(by.saved())).toEqual([])
})

it("keeps a card in the deck's style through undo, redo, a second switch and undo again", async () => {
  const by = agent()
  const { deck } = (await by.execute("createDeck()")).fields
  restyle(by, deck, "consulting")
  const id = (await by.execute(`const id = ${card}; id`, deck)).fields.result as doom.NodeId
  const deleted = await by.execute(`remove({ targets: ["${id}"] })`, deck)
  expect((await by.execute('variables({ style: "house" })', deck)).fields).toMatchObject({ ok: true })
  expect((await by.undo(deck, deleted.fields.runId)).fields).toMatchObject({ ok: true })
  restyle(by, deck, "editorial")
  expect(lookOf(by.saved(), id)).toEqual(styled("editorial"))
  const again = await by.execute(`remove({ targets: ["${id}"] })`, deck)
  restyle(by, deck, "consulting")
  expect((await by.undo(deck, again.fields.runId)).fields).toMatchObject({ ok: true })
  expect(lookOf(by.saved(), id)).toEqual(styled("consulting"))
  expect(stale(by.saved())).toEqual([])
})

it("brings a deleted slide back with every bound layer inside it in the deck's style", async () => {
  const by = agent()
  const { deck } = (await by.execute("createDeck()")).fields
  restyle(by, deck, "consulting")
  const made = await by.execute(
    `const s = insert({ kind: "slide" }); const id = insert({ parent: s, kind: "frame", radius: "{radius.card}", gap: "{gap.group}", layout: "row", box: { x: 0, y: 0, w: 400, h: 400 } }); insert({ parent: id, kind: "shape", shape: "rect", radius: "{radius.card}" }); [s, id]`,
    deck,
  )
  const [slide, id] = made.fields.result as [doom.NodeId, doom.NodeId]
  const deleted = await by.execute(`remove({ targets: ["${slide}"] })`, deck)
  expect(deleted.fields).toMatchObject({ ok: true })
  expect((await by.execute('variables({ style: "house" })', deck)).fields).toMatchObject({ ok: true })
  expect((await by.undo(deck, deleted.fields.runId)).fields).toMatchObject({ ok: true })
  expect(doom.propOf(by.saved().nodes.get(id), "radius")).toBe(styled("house").radius)
  expect(doom.descendantsOf(by.saved(), slide).map((node) => node.id)).toContain(id)
  expect(stale(by.saved())).toEqual([])
})

it("heals an undo of nearly 5,000 layers in pieces that each stay far inside one change's limit", async () => {
  const by = agent()
  const { deck } = (await by.execute("createDeck()")).fields
  restyle(by, deck, "consulting")
  const sizes: number[] = []
  const edit = by.host.edit
  const spied: DeckHost["edit"] = async (at, sent) => {
    sizes.push(doom.bytesOf(JSON.stringify(sent)))
    return edit(at, sent)
  }
  Object.assign(by.host, { edit: spied })
  const per = Math.floor(doom.limits.elements / doom.limits.slides) - 1
  const slides = Array.from(
    { length: doom.limits.slides - 1 },
    () =>
      `{ const s = insert({ kind: "slide" }); for (let i = 0; i < ${String(per)}; i += 1) insert({ parent: s, kind: "frame", radius: "{radius.card}", gap: "{gap.group}", layout: "row", box: { x: i, y: 0, w: 10, h: 10 } }) }`,
  )
  for (const script of slides) expect((await by.execute(script, deck)).fields).toMatchObject({ ok: true })
  const ids = [...by.saved().nodes.values()]
    .filter((node) => node.type === "slide")
    .slice(1)
    .map((node) => node.id)
  const deleted = await by.execute(`remove({ targets: ${JSON.stringify(ids)} })`, deck)
  expect(deleted.fields).toMatchObject({ ok: true })
  expect((await by.execute('variables({ style: "house" })', deck)).fields).toMatchObject({ ok: true })
  sizes.length = 0
  expect((await by.undo(deck, deleted.fields.runId)).fields).toMatchObject({ ok: true })
  expect(stale(by.saved())).toEqual([])
  expect(by.saved().nodes.size).toBeGreaterThanOrEqual(4_900)
  expect(sizes.length).toBeGreaterThan(1)
  expect(Math.max(...sizes)).toBeLessThan(doom.limits.body / 2)
}, 60_000)

it("heals a block an agent's undo brings back without unlinking it, so its next data change still redraws it", async () => {
  const by = agent()
  const { deck } = (await by.execute("createDeck()")).fields
  restyle(by, deck, "consulting")
  const slide = (await by.execute('const s = insert({ kind: "slide" }); s', deck)).fields.result as doom.NodeId
  const placed = await by.execute(`insert({ parent: ${JSON.stringify(slide)}, kind: "block", block: "swot" })`, deck)
  const root = placed.fields.result as doom.NodeId
  const origin = doom.propOf(by.saved().nodes.get(root), "origin")
  expect(origin).toBeDefined()
  const deleted = await by.execute(`remove({ targets: ["${root}"] })`, deck)
  expect((await by.execute('variables({ style: "house" })', deck)).fields).toMatchObject({ ok: true })
  const sent: doom.Edit[] = []
  const edit = by.host.edit
  const spied: DeckHost["edit"] = async (at, change) => {
    sent.push(change)
    return edit(at, change)
  }
  Object.assign(by.host, { edit: spied })
  expect((await by.undo(deck, deleted.fields.runId)).fields).toMatchObject({ ok: true })
  const inside = new Set(doom.descendantsOf(by.saved(), root).map((node) => node.id))
  const healed = sent.slice(1).flatMap((change) => change.writes)
  expect(healed.filter((write) => inside.has(write.node)).length).toBeGreaterThan(0)
  expect(healed.every((write) => write.prop === "bound" || write.prop === "radius" || write.prop === "strokes")).toBe(
    true,
  )
  expect(doom.propOf(by.saved().nodes.get(root), "origin")).toEqual(origin)
  expect(stale(by.saved())).toEqual([])
  const redrawn = await by.execute(
    `update({ target: "${root}", props: { strengths: "Fastest route planning" } })`,
    deck,
  )
  expect(redrawn.fields).toMatchObject({ ok: true })
  const words = doom
    .descendantsOf(by.saved(), root)
    .map((node) => doom.propOf(node, "text")?.chars)
    .join(" ")
  expect(words).toContain("Fastest route planning")
  expect(doom.propOf(by.saved().nodes.get(root), "origin")).toBeDefined()
  expect(stale(by.saved())).toEqual([])
})
