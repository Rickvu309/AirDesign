import * as doom from "@airdesign/doom"
import {
  createDoomDeck,
  memoryDoomRemote,
  openDoomDeck,
  type DoomDeck,
  type DoomRemote,
  type DoomStorage,
} from "@airdesign/live"
import { expect, it, vi } from "vitest"
import { reloadOnce } from "../apps/web/src/lib/newer-build.js"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/newer-reload/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type State = NonNullable<ReturnType<ListGraph["states"]["get"]>>
type Edge = ListGraph["edges"][number]
type Saved = NonNullable<Awaited<ReturnType<DoomStorage["read"]>>>
type Changed = Parameters<DoomStorage["write"]>[0]

const id = doom.nodeId
const [deckNode, row, slide, card] = [id("s:1"), id("s:2"), id("s:3"), id("s:4")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: card, prop: "type", value: "frame" },
    { node: card, prop: "parent", value: at(slide) },
  ],
}
const named = { e1: card, e2: slide } as const
const deckName = "newer-reload"
const newer = { ok: false, refusal: "newer" } as const
const onces = (queue: readonly { readonly edit: doom.Edit }[] | undefined) =>
  (queue ?? []).map((each) => each.edit.once).filter((once) => once in named)

function deviceOf() {
  let committed: Saved | undefined
  const pending: { readonly changed: Changed; readonly done: () => void }[] = []
  const snapshotAt = (index: number): readonly string[] => {
    for (let back = index; back >= 0; back -= 1) {
      const queue = pending[back]?.changed.queue
      if (queue !== undefined) return onces(queue)
    }
    return onces(committed?.queue)
  }
  const commitOne = () => {
    const head = pending.shift()
    if (head === undefined) return
    const { fold, queue, role } = head.changed
    const kept = fold ?? committed?.fold
    const held = role ?? committed?.role
    committed = {
      ...(kept === undefined ? {} : { fold: kept }),
      queue: queue ?? committed?.queue ?? [],
      ...(held === undefined ? {} : { role: held }),
    }
    head.done()
  }
  const groups = () => {
    const found: string[][] = []
    for (let index = 0; index < pending.length; index += 1) {
      const snapshot = [...snapshotAt(index)]
      const last = found.at(-1)
      if (last === undefined || last.join() !== snapshot.join()) found.push(snapshot)
    }
    return found
  }
  return {
    storage(alive: () => boolean): DoomStorage {
      return {
        read: async () => committed,
        write: (changed) =>
          alive()
            ? new Promise<void>((done) => void pending.push({ changed, done }))
            : new Promise<void>(() => undefined),
        drop: async () => {
          committed = undefined
        },
      }
    },
    device: () => onces(committed?.queue),
    groups,
    commitGroup() {
      const head = groups()[0]
      if (head === undefined) return
      while (pending.length > 0 && snapshotAt(0).join() === head.join()) commitOne()
    },
    flush() {
      while (pending.length > 0) commitOne()
    },
  }
}

async function replay(route: readonly { readonly edge: Edge; readonly target: State }[], initial: State) {
  const shared = memoryDoomRemote(start)
  const device = deviceOf()
  const world = {
    server: 1,
    web: 1,
    made: [] as string[],
    busy: false,
    reloadedFrom: 0,
    reloadedKey: null as string | null,
    stuck: false,
  }
  type Tab = { code: number; deck: DoomDeck; alive: boolean; held: (() => void)[] }
  let tab: Tab | undefined

  const remoteFor = (current: () => Tab | undefined, code: number): DoomRemote => {
    const ahead = () => world.server > code
    return {
      create: (body) => shared.create(body),
      open: async (body) => (ahead() ? newer : shared.open(body)),
      since: async (body, signal) => (ahead() ? newer : shared.since(body, signal)),
      edit: (body) =>
        new Promise((resolve) => {
          const mine = current()
          mine?.held.push(() => {
            void shared.edit(body).then((answer) => resolve(ahead() ? newer : answer))
          })
        }),
    }
  }

  async function settle() {
    for (let round = 0; round < 6; round += 1) await new Promise<void>((done) => setImmediate(done))
  }

  async function open(code: number, how: "create" | "open") {
    const next: Tab = { code, deck: undefined as unknown as DoomDeck, alive: true, held: [] }
    const remote = remoteFor(() => (tab === next ? next : undefined), code)
    const options = {
      client: `tab${String(code)}`,
      once: () => world.made.at(-1) ?? "none",
      storage: device.storage(() => next.alive),
    }
    const opening =
      how === "create" ? createDoomDeck(remote, deckName, options) : openDoomDeck(remote, deckName, options)
    if (how === "create") {
      await settle()
      device.flush()
    }
    const opened = await opening
    if (!opened.ok) throw new Error(`open refused ${opened.refusal}`)
    next.deck = opened.deck
    tab = next
    if (how === "open") void next.deck.sync()
    await settle()
  }

  const page = {
    build: () => `code ${String(tab?.code)}`,
    store: () => ({
      getItem: () => world.reloadedKey,
      setItem: (_key: string, value: string) => {
        world.reloadedKey = value
        world.reloadedFrom = tab?.code ?? 0
      },
    }),
    reload: () => undefined,
  }

  async function reopen(landed: number) {
    const old = tab!
    old.alive = false
    old.held.length = 0
    world.stuck = false
    await open(landed, "open")
  }

  async function taken() {
    const answer = await shared.open({ deck: deckName })
    if (!answer.ok) throw new Error("server read")
    return [...answer.fold.onces.keys()].filter((once) => once in named).sort()
  }

  const observe = async () => ({
    code: tab!.code,
    web: world.web,
    server: world.server,
    queue: onces(tab!.deck.pending().map((edit) => ({ edit }))),
    writes: device.groups(),
    device: device.device(),
    taken: await taken(),
    made: [...world.made].sort(),
    newer: tab!.deck.newer(),
    busy: world.busy,
    reloaded: world.reloadedFrom,
    stuck: world.stuck,
  })
  const shown = ({ waiting: _waiting, ...rest }: State) => ({
    ...rest,
    taken: [...(rest.taken as string[])].sort(),
    made: [...(rest.made as string[])].sort(),
  })
  const reaches = async (state: State, label: string) => {
    await settle()
    await vi.waitFor(async () => expect(await observe(), label).toEqual(shown(state)), { interval: 1, timeout: 2_000 })
  }

  await open(1, "create")
  await reaches(initial, view.state(initial))
  let now = initial
  for (const { edge, target } of route) {
    const { action } = edge
    const deck = tab!.deck
    if (action === "ShipServer") world.server = 2
    else if (action === "ShipWeb") world.web = 2
    else if (action === "Grab") world.busy = true
    else if (action === "LetGo") {
      const name = world.made.includes("e1") ? "e2" : "e1"
      world.made.push(name)
      world.busy = false
      const pushed = deck.push([{ node: named[name], prop: "name", value: name }], undefined)
      if (!pushed.ok) throw new Error("push refused")
    } else if (action === "Store") device.commitGroup()
    else if (action === "Send") tab!.held.shift()?.()
    else if (action === "Read") await deck.catchUp()
    else if (action === "Reload") {
      expect(await deck.saved()).toBe(true)
      expect(reloadOnce(page)).toBe(true)
      await reopen(target.code as number)
    } else if (action === "GiveUp") {
      expect(await deck.saved()).toBe(true)
      expect(reloadOnce(page)).toBe(false)
      world.stuck = true
    } else if (action === "Press") {
      expect(await deck.saved()).toBe(true)
      await reopen(world.web)
    } else throw new Error(`unknown step ${action}`)
    await reaches(target, `${view.state(now)} -${action}-> ${view.state(target)}`)
    now = target
  }
  if (tab !== undefined) tab.alive = false
}

it("replays every newer-reload edge through the device deck and the reload rule", async () => {
  const topic = topics(process.cwd()).find((topic: { name: string }) => topic.name === "newer-reload")
  if (topic === undefined) throw new Error("no newer-reload spec")
  const [dump] = await dumpTopics([topic])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const first = [...graph.states].find(
    ([, state]) =>
      state.code === 1 &&
      state.server === 1 &&
      state.web === 1 &&
      (state.made as string[]).length === 0 &&
      state.busy === false,
  )
  if (first === undefined) throw new Error("no initial state")
  const [initialId, initial] = first
  const paths = new Map<string, { readonly edge: Edge; readonly target: State }[]>([[initialId, []]])
  let checked = 0
  for (const [from, path] of paths) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const target = graph.states.get(edge.to)!
      const route = [...path, { edge, target }]
      await replay(route, initial)
      checked += 1
      if (!paths.has(edge.to)) paths.set(edge.to, route)
    }
  }
  expect(checked).toBe(graph.edges.length)
  expect(paths.size).toBe(graph.states.size)
  expect(new Set(graph.edges.map((edge) => edge.action)).size).toBe(10)
}, 600_000)
