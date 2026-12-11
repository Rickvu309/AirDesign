import * as doom from "@airdesign/doom"
import {
  block,
  fitMeasure,
  placementRules,
  rebuildOf,
  redrawBlocks,
  refitBlocks,
  staleNumbers,
  startRules,
  style,
} from "@airdesign/taste"
import { expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import type { DoomDeck } from "./doom-deck-types.js"
import { memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { deckNode, start } from "./testing/offline-tabs.js"

const theme = style("house")!.theme
const size = { w: 1920, h: 1080 }
const styled: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: theme },
    { node: deckNode, prop: "size", value: size },
  ],
}
const regions = ["North", "South", "East"]
const rowsOf = (values: readonly number[]) => regions.map((name, at) => [name, values[at]!])
const [first, next] = [rowsOf([58, 14, 9]), rowsOf([61, 17, 9])]

async function tabs() {
  const remote = memoryDoomRemote(styled)
  const join = async (client: string, how: "create" | "open") => {
    let made = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(remote, "replay", {
      once: () => `${client}-${String((made += 1))}`,
      client,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
      measure: () => fitMeasure,
      refit: refitBlocks,
      redraw: redrawBlocks,
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const mine = await join("a", "create")
  return { remote, mine, theirs: await join("b", "open") }
}

async function placed(kind: string, mine: DoomDeck, theirs: DoomDeck) {
  const slide = doom.slidesOf(theirs.view())[0]!.id
  const piece = block(kind, { title: "Sales by region", rows: first }, { theme, size, room: { w: 1280 } })
  const made = doom.intentWrites(
    theirs.view(),
    [
      {
        op: "paste",
        parent: slide,
        piece,
        box: { x: 120, y: 280 },
      },
    ],
    { mint: theirs.mint, placement: placementRules, starts: startRules },
  )
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  expect(theirs.push(made.writes).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  return doom.childrenOf(mine.view(), slide).at(-1)!.id
}

function dataWrites(theirs: DoomDeck, root: doom.NodeId) {
  const node = theirs.view().nodes.get(root)!
  const { w, h } = doom.propOf(node, "box")!
  const { base, next: drawn } = rebuildOf(doom.propOf(node, "origin")!, { rows: next }, { theme, size, room: { w, h } })
  const made = doom.intentWrites(theirs.view(), [{ op: "rebuild", target: root, base, next: drawn }], {
    mint: theirs.mint,
    placement: placementRules,
    starts: startRules,
    measure: fitMeasure,
  })
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  return made.writes
}

async function dataChange(theirs: DoomDeck, root: doom.NodeId) {
  await theirs.catchUp()
  expect(theirs.push(dataWrites(theirs, root)).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
}

function seen(deck: DoomDeck, root: doom.NodeId) {
  const fold = deck.server()
  const node = fold.nodes.get(root)
  const printed = (name: string) =>
    doom.propOf(
      doom.descendantsOf(fold, root).find((each) => doom.propOf(each, "name") === `Value: ${name}`),
      "text",
    )?.chars
  const stale = staleNumbers(
    fold,
    doom.slidesOf(fold).map(({ id }) => id),
  )
  return {
    linked: doom.propOf(node, "origin") !== undefined,
    data: (doom.propOf(node, "origin")?.props as { readonly rows?: unknown } | undefined)?.rows,
    printed: regions.map(printed),
    named: stale.found.map(({ kept }) => kept),
  }
}

const follows = { linked: true, data: next, printed: ["61", "17", "9"], named: [] }
const typed = { linked: true, data: next, printed: ["61", "14 pts", "9"], named: ["14 pts"] }

async function walk(kind: string) {
  const { mine, theirs } = await tabs()
  const root = await placed(kind, mine, theirs)
  const label = doom.descendantsOf(mine.view(), root).find((each) => doom.propOf(each, "name") === "Value: South")!
  expect(
    mine.push([{ node: label.id, prop: "text", value: { ...doom.propOf(label, "text")!, chars: "14 pts" } }]).ok,
  ).toBe(true)
  const wide = doom.propOf(mine.view().nodes.get(root), "box")!
  expect(mine.push([{ node: root, prop: "box", value: { ...wide, w: 700 } }]).ok).toBe(true)
  const narrow = doom.propOf(mine.view().nodes.get(root), "box")!
  expect(mine.push([{ node: root, prop: "box", value: { ...narrow, w: wide.w } }]).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await dataChange(theirs, root)
  await mine.catchUp()
  const steps: unknown[] = [seen(mine, root)]
  for (const key of ["undo", "undo", "undo", "redo", "redo", "redo"] as const) {
    expect(mine[key]().ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    await mine.catchUp()
    steps.push(seen(mine, root))
  }
  return { steps, width: () => doom.propOf(mine.server().nodes.get(root), "box")!.w, wide, narrow }
}

it.each(["column", "bar"])(
  "keeps a %s chart linked and printing its data at every undo and redo of a person's resizes and typed label made before another writer changed the data",
  async (kind) => {
    const { steps } = await walk(kind)
    expect(steps).toEqual([typed, typed, typed, follows, typed, typed, typed])
  },
)

it("redoes an agent's data run after a person undid it and then undid their own resize made after the run", async () => {
  const { remote, mine, theirs } = await tabs()
  const root = await placed("column", mine, theirs)
  await theirs.catchUp()
  const author: doom.Author = { kind: "agent", id: "aira", run: "run-1" }
  const writes = dataWrites(theirs, root)
  const sent = await remote.edit({ deck: "replay", edit: { once: "r-1", author, phase: "start", writes } })
  expect(sent, JSON.stringify(sent)).toMatchObject({ ok: true })
  expect((await remote.edit({ deck: "replay", edit: { once: "r-2", author, phase: "stop", writes: [] } })).ok).toBe(
    true,
  )
  await mine.catchUp()
  const box = doom.propOf(mine.view().nodes.get(root), "box")!
  expect(mine.push([{ node: root, prop: "box", value: { ...box, w: 700 } }]).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  const undone = await mine.undoRun("run-1")
  if (!undone.ok) throw new Error(undone.reason)
  await undone.saved
  expect(mine.undo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  const redone = await mine.redoRun("run-1")
  expect(redone.ok).toBe(true)
  if (redone.ok) await redone.saved
  expect(await mine.sync()).toEqual({ ok: true })
  expect(seen(mine, root)).toEqual(follows)
})

it.fails.each(["bar"])(
  "prints a %s chart's data at every step when a person undoes an agent's data run after their own resize, undoes and redoes the resize, and redoes the run",
  async (kind) => {
    const { remote, mine, theirs } = await tabs()
    const root = await placed(kind, mine, theirs)
    await theirs.catchUp()
    const author: doom.Author = { kind: "agent", id: "aira", run: "run-1" }
    const writes = dataWrites(theirs, root)
    const sent = await remote.edit({ deck: "replay", edit: { once: "r-1", author, phase: "start", writes } })
    expect(sent, JSON.stringify(sent)).toMatchObject({ ok: true })
    expect((await remote.edit({ deck: "replay", edit: { once: "r-2", author, phase: "stop", writes: [] } })).ok).toBe(
      true,
    )
    await mine.catchUp()
    const box = doom.propOf(mine.view().nodes.get(root), "box")!
    expect(mine.push([{ node: root, prop: "box", value: { ...box, w: 700 } }]).ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    const before = { linked: true, data: first, printed: ["58", "14", "9"], named: [] }
    const undone = await mine.undoRun("run-1")
    if (!undone.ok) throw new Error(undone.reason)
    await undone.saved
    expect(await mine.sync()).toEqual({ ok: true })
    const steps: unknown[] = [seen(mine, root)]
    for (const key of ["undo", "redo"] as const) {
      expect(mine[key]().ok).toBe(true)
      expect(await mine.sync()).toEqual({ ok: true })
      steps.push(seen(mine, root))
    }
    const redone = await mine.redoRun("run-1")
    if (!redone.ok) throw new Error(redone.reason)
    await redone.saved
    expect(await mine.sync()).toEqual({ ok: true })
    steps.push(seen(mine, root))
    expect(steps).toEqual([before, before, before, follows])
  },
)

it.fails("keeps a move a person undid and redid after an agent's run moved the chart, when they then undo the run", async () => {
  const { remote, mine, theirs } = await tabs()
  const root = await placed("bar", mine, theirs)
  await theirs.catchUp()
  const placedBox = doom.propOf(theirs.view().nodes.get(root), "box")!
  const base = theirs.view().revs.get(root)?.get("box")
  const author: doom.Author = { kind: "agent", id: "aira", run: "run-1" }
  const writes: doom.Write[] = [
    { node: root, prop: "box", value: { ...placedBox, x: placedBox.x + 80 }, ...(base === undefined ? {} : { base }) },
  ]
  const sent = await remote.edit({ deck: "replay", edit: { once: "r-1", author, phase: "start", writes } })
  expect(sent, JSON.stringify(sent)).toMatchObject({ ok: true })
  expect((await remote.edit({ deck: "replay", edit: { once: "r-2", author, phase: "stop", writes: [] } })).ok).toBe(
    true,
  )
  await mine.catchUp()
  const box = doom.propOf(mine.view().nodes.get(root), "box")!
  expect(mine.push([{ node: root, prop: "box", value: { ...box, x: box.x + 40 } }]).ok).toBe(true)
  for (const key of ["undo", "redo"] as const) {
    expect(await mine.sync()).toEqual({ ok: true })
    expect(mine[key]().ok).toBe(true)
  }
  expect(await mine.sync()).toEqual({ ok: true })
  const undone = await mine.undoRun("run-1")
  if (undone.ok) await undone.saved
  expect(await mine.sync()).toEqual({ ok: true })
  const stored = mine.server().nodes.get(root)
  expect([doom.propOf(stored, "box")?.x, doom.propOf(stored, "hand")?.["box.x"]]).toEqual([box.x + 40, true])
})

it("writes only a person's own cells when they undo and redo a recolour inside a block with no other writer", async () => {
  const { mine, theirs } = await tabs()
  const slide = doom.slidesOf(theirs.view())[0]!.id
  const made = doom.intentWrites(
    theirs.view(),
    [{ op: "paste", parent: slide, piece: block("assumptions", {}, { theme, size, room: { w: 1280 } }) }],
    { mint: theirs.mint, placement: placementRules, starts: startRules },
  )
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  expect(theirs.push(made.writes).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  const filled = doom.descendantsOf(mine.view(), root).find((each) => (doom.propOf(each, "fills") ?? []).length > 0)!
  expect(
    mine.push([{ node: filled.id, prop: "fills", value: [{ kind: "solid", color: { var: "accent4" } }] }]).ok,
  ).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  const linkedAt = () => mine.server().revs.get(root)?.get("origin")
  const placedAt = linkedAt()
  for (const key of ["undo", "redo"] as const) {
    expect(mine[key]().ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    expect(linkedAt()).toBe(placedAt)
  }
})

it("keeps a chart unlinked with another tab's hand edits when a person undoes a resize after that tab changed the data and then unlinked it", async () => {
  const { mine, theirs } = await tabs()
  const root = await placed("bar", mine, theirs)
  const wide = doom.propOf(mine.view().nodes.get(root), "box")!
  expect(mine.push([{ node: root, prop: "box", value: { ...wide, w: 900 } }]).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await dataChange(theirs, root)
  const bar = doom.descendantsOf(theirs.view(), root).find((each) => doom.propOf(each, "name") === "Bar: South")!
  const painted = [{ kind: "solid", color: { var: "accent4" } }] as const
  expect(
    theirs.push([
      { node: root, prop: "radius", value: 12 },
      { node: bar.id, prop: "fills", value: painted },
    ]).ok,
  ).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(mine.undo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  const stored = mine.server()
  expect(doom.propOf(stored.nodes.get(root), "origin")).toBeUndefined()
  expect(doom.propOf(stored.nodes.get(root), "radius")).toBe(12)
  expect(doom.propOf(stored.nodes.get(bar.id), "fills")).toEqual(painted)
  expect(doom.propOf(stored.nodes.get(root), "box")!.w).toBe(wide.w)
  expect(seen(mine, root).printed).toEqual(["61", "17", "9"])
})
