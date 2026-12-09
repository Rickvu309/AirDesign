import * as doom from "@airdesign/doom"
import { placement, starts, testTheme } from "@airdesign/doom/testing"
import fc from "fast-check"
import { expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import type { DoomDeck } from "./doom-deck.js"
import { type DoomRemote, memoryDoomRemote } from "./doom-remote.js"
import { type DoomStorage, memoryStorage } from "./doom-storage.js"
import { card, deckNode, slide, start, words } from "./testing/offline-tabs.js"

const sized = (y: number) => ({ x: 0, y, w: 300, h: 80, rotation: 0, flipH: false, flipV: false })
const drawn = (value: string): doom.TreeNode => ({
  type: "frame",
  name: "KPI",
  props: { box: sized(0), origin: { block: "kpi", props: { value } } },
  children: [
    { type: "shape", name: "Value", props: { box: sized(0), text: words(value) } },
    { type: "shape", name: "Label", props: { box: sized(100), text: words("Revenue") } },
  ],
})
const styled: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: testTheme },
    { node: deckNode, prop: "size", value: { w: 1920, h: 1080 } },
  ],
}

type Chart = { readonly root: doom.NodeId; readonly label: doom.NodeId; readonly value: doom.NodeId }
type Write = (deck: DoomDeck, chart: Chart) => readonly doom.Write[]

const box = (deck: DoomDeck, node: doom.NodeId, x: number) => {
  const now = doom.propOf(deck.view().nodes.get(node), "box")
  return now === undefined ? [] : [{ node, prop: "box" as const, value: { ...now, x } }]
}
const mineOps: Record<string, Write> = {
  rename: () => [{ node: card, prop: "name", value: "Mine" }],
  move: (deck) => box(deck, card, 333),
  recolour: (_, chart) => [{ node: chart.value, prop: "fills", value: [{ kind: "solid", color: { var: "accent3" } }] }],
  detachChild: (_, chart) => [{ node: chart.label, prop: "parent", value: null }],
  childMove: (deck, chart) => box(deck, chart.label, 40),
}
const otherOps: Record<string, Write> = {
  none: () => [],
  rename: () => [{ node: card, prop: "name", value: "Theirs" }],
  move: (deck) => box(deck, card, 777),
  opacity: (_, chart) => [{ node: chart.root, prop: "opacity", value: 0.5 }],
  data: (deck, chart) => {
    const made = doom.intentWrites(
      deck.view(),
      [{ op: "rebuild", target: chart.root, base: drawn("42"), next: drawn("57") }],
      { mint: deck.mint, placement, starts },
    )
    return "refused" in made ? [] : made.writes
  },
  deleteChild: (_, chart) => [{ node: chart.value, prop: "parent", value: null }],
}

type Case = {
  readonly mine: string
  readonly other: string
  readonly redo: boolean
  readonly otherFirst: boolean
  readonly sent: number
  readonly caught: boolean
  readonly logRead: boolean
}

const shape = (fold: doom.Doom) =>
  JSON.stringify(
    [...fold.nodes.entries()]
      .sort(([one], [two]) => (one < two ? -1 : 1))
      .map(([id, node]) => [id, Object.fromEntries(Object.entries(node).filter(([key]) => key !== "rev"))]),
  )

const withoutPresses = (device: DoomStorage): DoomStorage => ({
  ...device,
  async read() {
    const saved = await device.read()
    return saved === undefined ? undefined : { ...saved, queue: saved.queue.map(({ pressed: _, ...row }) => row) }
  },
})

async function play(c: Case, reload: "none" | "this" | "saved") {
  const remote = memoryDoomRemote(styled)
  const gate = { closed: false, allow: 0, caught: false, gone: false }
  const page = (dead: { gone: boolean }, unread = false): DoomRemote => ({
    ...remote,
    async edit(body) {
      if (dead.gone || (gate.closed && gate.allow <= 0)) throw new TypeError("offline")
      gate.allow -= 1
      return remote.edit(body)
    },
    async since(body, signal) {
      if (dead.gone || (gate.closed && gate.allow <= 0 && !gate.caught)) throw new TypeError("offline")
      if (unread && body.rev === 0) throw new TypeError("offline")
      return remote.since(body, signal)
    },
  })
  const join = async (client: string, how: "create" | "open", storage: DoomStorage, wire: DoomRemote) => {
    let next = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(wire, "replay", {
      once: () => `${client}-${String((next += 1))}`,
      client,
      storage,
      pause: () => Promise.resolve(),
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const device = memoryStorage()
  const first = { gone: false }
  const mine = await join("a", "create", device, page(first))
  const theirs = await join("b", "open", memoryStorage(), remote)
  const pasted = doom.intentWrites(mine.view(), [{ op: "paste", piece: drawn("42"), parent: slide }], {
    mint: mine.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  mine.push(pasted.writes)
  await mine.sync()
  await mine.catchUp()
  await theirs.catchUp()
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  const named = (name: string) =>
    doom.childrenOf(mine.view(), root).find((child) => doom.propOf(child, "name") === name)!.id
  const chart = { root, label: named("Label"), value: named("Value") }
  const other = async () => {
    await theirs.catchUp()
    const writes = otherOps[c.other]!(theirs, chart)
    if (writes.length > 0 && theirs.push(writes).ok) await theirs.sync()
  }

  gate.closed = true
  if (c.otherFirst) await other()
  const writes = mineOps[c.mine]!(mine, chart)
  if (writes.length === 0 || !mine.push(writes).ok) return undefined
  if (!mine.undo().ok) return undefined
  if (c.redo) mine.redo()
  if (!c.otherFirst) await other()
  gate.allow = c.sent
  await mine.sync()
  gate.allow = 0
  if (c.caught) {
    gate.caught = true
    await mine.catchUp()
    gate.caught = false
  }
  await mine.saved()

  let tab = mine
  if (reload !== "none") {
    first.gone = true
    const saved = reload === "saved" ? withoutPresses(device) : device
    tab = await join("a", "open", saved, page({ gone: false }, !c.logRead))
  }
  gate.closed = false
  for (let round = 0; round < 3; round += 1) {
    await tab.sync()
    await theirs.sync()
    await tab.catchUp()
    await theirs.catchUp()
  }
  const stored = await remote.open({ deck: "replay" })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  return { deck: shape(stored.fold), waiting: tab.pending().length }
}

it("ends a reloaded page's waiting undo where no reload ends it, or where its saved undo ends when the log is out of reach", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.record({
        mine: fc.constantFrom(...Object.keys(mineOps)),
        other: fc.constantFrom(...Object.keys(otherOps)),
        redo: fc.boolean(),
        otherFirst: fc.boolean(),
        sent: fc.integer({ min: 0, max: 2 }),
        caught: fc.boolean(),
        logRead: fc.boolean(),
      }),
      async (c) => {
        const kept = await play(c, "none")
        fc.pre(kept !== undefined)
        const reloaded = await play(c, "this")
        expect(reloaded?.waiting).toBe(0)
        if (c.logRead) expect(reloaded?.deck).toBe(kept?.deck)
        else expect([kept?.deck, (await play(c, "saved"))?.deck]).toContain(reloaded?.deck)
      },
    ),
    {
      numRuns: 240,
      examples: [
        [{ mine: "detachChild", other: "data", redo: false, otherFirst: false, sent: 1, caught: true, logRead: true }],
      ],
    },
  )
}, 120_000)
