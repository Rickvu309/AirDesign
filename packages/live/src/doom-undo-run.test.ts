import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { placed as box } from "./testing/offline-tabs.js"

const id = doom.nodeId
const deckNode = id("s:1")
const row = id("s:2")
const slide = id("s:3")
const title = id("s:4")
const made = id("agent:1")
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: title, prop: "type", value: "shape" },
    { node: title, prop: "parent", value: at(slide) },
    { node: title, prop: "box", value: box(0) },
  ],
}

const agent = (run: string): doom.Author => ({ kind: "agent", id: "aira", run })

async function join(remote: ReturnType<typeof memoryDoomRemote>, how: "create" | "open", tab = "tab") {
  let next = 0
  const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(remote, "run", {
    once: () => `${tab}-${(next += 1)}`,
    client: "tab",
    storage: memoryStorage(),
    pause: () => Promise.resolve(),
  })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  return opened.deck
}

async function land(remote: ReturnType<typeof memoryDoomRemote>, edit: doom.Edit) {
  const answer = await remote.edit({ deck: "run", edit })
  expect(answer.ok).toBe(true)
}

const xOf = (view: doom.Doom) => (view.nodes.get(title) as { box?: { x: number } }).box?.x

async function ranRun(remote: ReturnType<typeof memoryDoomRemote>) {
  await land(remote, {
    once: "a1",
    author: agent("run-1"),
    phase: "start",
    writes: [{ node: title, prop: "box", value: box(10) }],
  })
  await land(remote, { once: "a2", author: agent("run-1"), phase: "stop", writes: [] })
}

describe("redoing an agent's run a person undid", () => {
  it("brings the run back exactly from another tab, which can undo it again", async () => {
    const remote = memoryDoomRemote(start)
    const mine = await join(remote, "create")
    await ranRun(remote)
    await mine.catchUp()
    const undone = await mine.undoRun("run-1")
    if (!undone.ok) throw new Error(undone.reason)
    await undone.saved
    expect((await mine.sync()).ok).toBe(true)
    const other = await join(remote, "open", "other")
    expect(xOf(other.view())).toBe(0)
    expect(await other.redoable("run-1")).toEqual({ ok: true })
    const redone = await other.redoRun("run-1")
    if (!redone.ok) throw new Error(redone.reason)
    expect(xOf(other.view())).toBe(10)
    await redone.saved
    expect((await other.sync()).ok).toBe(true)
    await mine.catchUp()
    expect(xOf(mine.view())).toBe(10)
    expect(mine.view().runs.get("run-1")?.undone).toBe(false)
    const again = await mine.undoRun("run-1")
    expect(again.ok).toBe(true)
    expect(xOf(mine.view())).toBe(0)
  })

  it("says which layer changed since the undo and leaves it as the person set it", async () => {
    const remote = memoryDoomRemote(start)
    const mine = await join(remote, "create")
    await ranRun(remote)
    await mine.catchUp()
    const undone = await mine.undoRun("run-1")
    if (!undone.ok) throw new Error(undone.reason)
    mine.push([{ node: title, prop: "box", value: box(70) }])
    expect(await mine.redoable("run-1")).toEqual({ ok: false, reason: "changed", changed: [title] })
    expect(await mine.redoRun("run-1")).toEqual({ ok: false, reason: "changed", changed: [title] })
    expect(xOf(mine.view())).toBe(70)
  })
})

function heldEdits(remote: ReturnType<typeof memoryDoomRemote>) {
  const waiting: (() => void)[] = []
  let holding = false
  const release = () => {
    holding = false
    for (const go of waiting.splice(0)) go()
  }
  const held: typeof remote = {
    ...remote,
    edit: async (body) => {
      if (holding) await new Promise<void>((go) => waiting.push(go))
      return remote.edit(body)
    },
    run: async (body) => {
      const answer = await remote.run!(body)
      release()
      return answer
    },
  }
  return { remote: held, hold: () => void (holding = true), release }
}

describe("asking whether a run the person just undid can be redone", () => {
  it("answers once the undo reaches the server, not before", async () => {
    const remote = memoryDoomRemote(start)
    const slow = heldEdits(remote)
    const mine = await join(slow.remote, "create")
    await ranRun(remote)
    await mine.catchUp()
    slow.hold()
    const undone = await mine.undoRun("run-1")
    if (!undone.ok) throw new Error(undone.reason)
    const asked = mine.redoable("run-1")
    setTimeout(slow.release, 20)
    expect(await asked).toEqual({ ok: true })
    const redone = await mine.redoRun("run-1")
    if (!redone.ok) throw new Error(redone.reason)
    expect(xOf(mine.view())).toBe(10)
  })

  it("lets the person redo their undo of a run another writer undid and redid before", async () => {
    const remote = memoryDoomRemote(start)
    const slow = heldEdits(remote)
    const mine = await join(slow.remote, "create")
    await ranRun(remote)
    const other = await join(remote, "open", "other")
    const first = await other.undoRun("run-1")
    if (!first.ok) throw new Error(first.reason)
    const back = await other.redoRun("run-1")
    if (!back.ok) throw new Error(back.reason)
    expect((await other.sync()).ok).toBe(true)
    await mine.catchUp()
    expect(xOf(mine.view())).toBe(10)
    slow.hold()
    const undone = await mine.undoRun("run-1")
    if (!undone.ok) throw new Error(undone.reason)
    const redone = mine.redoRun("run-1")
    setTimeout(slow.release, 20)
    const answer = await redone
    if (!answer.ok) throw new Error(answer.reason)
    expect(xOf(mine.view())).toBe(10)
    expect(mine.view().runs.get("run-1")?.undone).toBe(false)
  })
})

describe("undoing an agent's run", () => {
  it("takes the run's move back when the person moved the layer and then undid their own move", async () => {
    const remote = memoryDoomRemote(start)
    const mine = await join(remote, "create")
    await ranRun(remote)
    await mine.catchUp()
    expect(mine.push([{ node: title, prop: "box", value: box(70) }]).ok).toBe(true)
    expect((await mine.sync()).ok).toBe(true)
    expect(mine.undo().ok).toBe(true)
    expect((await mine.sync()).ok).toBe(true)
    expect(xOf(mine.view())).toBe(10)
    const undone = await mine.undoRun("run-1")
    expect([undone.ok, xOf(mine.view())]).toEqual([true, 0])
  })

  it("takes every edit of the run back in one step and paints it at once", async () => {
    const remote = memoryDoomRemote(start)
    const mine = await join(remote, "create")
    await land(remote, {
      once: "a1",
      author: agent("run-1"),
      phase: "start",
      writes: [{ node: title, prop: "box", value: box(10) }],
    })
    await land(remote, {
      once: "a2",
      author: agent("run-1"),
      writes: [
        { node: title, prop: "box", value: box(20) },
        { node: made, prop: "type", value: "shape" },
        { node: made, prop: "parent", value: at(slide) },
      ],
    })
    await land(remote, { once: "a3", author: agent("run-1"), phase: "stop", writes: [] })
    await mine.catchUp()
    expect(xOf(mine.view())).toBe(20)
    expect(mine.view().children.get(slide)).toContain(made)

    const turned = await mine.undoRun("run-1")

    expect(turned.ok).toBe(true)
    expect(xOf(mine.view())).toBe(0)
    expect(mine.view().children.get(slide) ?? []).not.toContain(made)
    if (!turned.ok) return
    await turned.saved
    expect((await mine.sync()).ok).toBe(true)
    const other = await join(remote, "open")
    expect(xOf(other.view())).toBe(0)
  })

  it("puts back a group the run took apart, with its layers inside it", async () => {
    const group = id("s:5")
    const remote = memoryDoomRemote({
      ...start,
      writes: [
        ...start.writes.filter((write) => write.node !== title || write.prop !== "parent"),
        { node: group, prop: "type", value: "frame" },
        { node: group, prop: "parent", value: at(slide) },
        { node: title, prop: "parent", value: at(group) },
      ],
    })
    const mine = await join(remote, "create")
    await land(remote, {
      once: "a1",
      author: agent("run-1"),
      phase: "start",
      writes: [
        { node: title, prop: "parent", value: { id: slide, at: orderKeyBetween(at(slide).at, null) } },
        { node: group, prop: "parent", value: null },
      ],
    })
    await land(remote, { once: "a2", author: agent("run-1"), phase: "stop", writes: [] })
    await mine.catchUp()
    expect(mine.view().children.get(slide)).toEqual([title])

    expect((await mine.undoRun("run-1")).ok).toBe(true)
    expect(mine.view().children.get(slide)).toEqual([group])
    expect(mine.view().children.get(group)).toEqual([title])
  })

  it("leaves what a person wrote after the run, and says so when nothing is left to undo", async () => {
    const remote = memoryDoomRemote(start)
    const mine = await join(remote, "create")
    await land(remote, {
      once: "a1",
      author: agent("run-1"),
      phase: "start",
      writes: [{ node: title, prop: "box", value: box(10) }],
    })
    await land(remote, { once: "a2", author: agent("run-1"), phase: "stop", writes: [] })
    await mine.catchUp()
    mine.push([{ node: title, prop: "box", value: box(77) }])
    await mine.sync()

    expect(await mine.undoRun("run-1")).toEqual({ ok: false, reason: "nothing" })
    expect(xOf(mine.view())).toBe(77)
  })

  it("names the frame the run made when it keeps it for the person's layer, instead of saying nothing is left", async () => {
    const remote = memoryDoomRemote(start)
    const mine = await join(remote, "create")
    await land(remote, {
      once: "a1",
      author: agent("run-1"),
      phase: "start",
      writes: [
        { node: made, prop: "type", value: "frame" },
        { node: made, prop: "parent", value: at(slide) },
      ],
    })
    await land(remote, { once: "a2", author: agent("run-1"), phase: "stop", writes: [] })
    await mine.catchUp()
    mine.push([{ node: title, prop: "parent", value: at(made) }])
    await mine.sync()

    expect(await mine.undoRun("run-1")).toEqual({ ok: false, reason: "left", kept: [made], left: [], waiting: [] })
    expect((mine.view().nodes.get(title) as { parent: { id: doom.NodeId } }).parent.id).toBe(made)
  })

  it.each(["watched", "after a reload"] as const)(
    "puts back another agent's write that the run wrote over (T7), %s",
    async (how) => {
      const remote = memoryDoomRemote(start)
      const first = await join(remote, "create")
      const claude = (run: string): doom.Author => ({ kind: "agent", id: "claude", run })
      await land(remote, {
        once: "a1",
        author: agent("run-1"),
        phase: "start",
        writes: [{ node: title, prop: "box", value: box(10) }],
      })
      await land(remote, {
        once: "b1",
        author: claude("run-2"),
        phase: "start",
        writes: [{ node: title, prop: "box", value: box(20) }],
      })
      await land(remote, {
        once: "a2",
        author: agent("run-1"),
        phase: "stop",
        writes: [{ node: title, prop: "box", value: box(30) }],
      })
      await first.catchUp()
      const mine = how === "watched" ? first : await join(remote, "open")

      expect(await mine.undoRun("run-1")).toMatchObject({ ok: true, kept: [] })
      expect(xOf(mine.view())).toBe(20)
    },
  )

  it.each(["watched", "after a reload"] as const)(
    "keeps a layer the run added that the person moved since, and names it (T8), %s",
    async (how) => {
      const remote = memoryDoomRemote(start)
      const first = await join(remote, "create")
      await land(remote, {
        once: "a1",
        author: agent("run-1"),
        phase: "start",
        writes: [
          { node: made, prop: "type", value: "shape" },
          { node: made, prop: "parent", value: at(slide) },
          { node: made, prop: "box", value: box(5) },
          { node: title, prop: "box", value: box(40) },
        ],
      })
      await first.catchUp()
      first.push([{ node: made, prop: "box", value: box(90) }])
      await first.sync()
      const mine = how === "watched" ? first : await join(remote, "open", "reloaded")

      expect(await mine.undoRun("run-1")).toMatchObject({ ok: true, kept: [made] })
      expect(mine.view().children.get(slide)).toContain(made)
      expect((mine.view().nodes.get(made) as { box?: { x: number } }).box?.x).toBe(90)
      expect(xOf(mine.view())).toBe(0)
    },
  )

  it("finds a run the tab did not see land, after a reload", async () => {
    const remote = memoryDoomRemote(start)
    await join(remote, "create")
    await land(remote, {
      once: "a1",
      author: agent("run-9"),
      phase: "start",
      writes: [{ node: title, prop: "box", value: box(40) }],
    })
    await land(remote, { once: "a2", author: agent("run-9"), phase: "stop", writes: [] })
    const later = await join(remote, "open")
    await later.catchUp()

    expect((await later.undoRun("run-9")).ok).toBe(true)
    expect(xOf(later.view())).toBe(0)
  })

  it("undoes a run it watched land without reading the deck's log again", async () => {
    const base = memoryDoomRemote(start)
    const asked: number[] = []
    const remote = {
      ...base,
      since: async (...args: Parameters<typeof base.since>) => (asked.push(args[0].rev), base.since(...args)),
    }
    const mine = await join(remote, "create")
    for (let step = 1; step <= 30; step += 1)
      await land(remote, {
        once: `p${step}`,
        author: { kind: "person", id: "other" },
        writes: [{ node: title, prop: "box", value: box(step) }],
      })
    await land(remote, {
      once: "a1",
      author: agent("run-1"),
      phase: "start",
      writes: [{ node: title, prop: "box", value: box(500) }],
    })
    await land(remote, { once: "a2", author: agent("run-1"), writes: [{ node: title, prop: "box", value: box(600) }] })
    await mine.catchUp()
    asked.length = 0

    expect((await mine.undoRun("run-1")).ok).toBe(true)

    expect(xOf(mine.view())).toBe(30)
    expect(Math.min(...asked)).toBeGreaterThanOrEqual(mine.server().rev)
  })

  it("undoes a run it did not see land, after a reload, without reading the deck's log from the start", async () => {
    const base = memoryDoomRemote(start)
    const asked: number[] = []
    const remote = {
      ...base,
      since: async (...args: Parameters<typeof base.since>) => (asked.push(args[0].rev), base.since(...args)),
    }
    await join(remote, "create")
    for (let step = 1; step <= 30; step += 1)
      await land(remote, {
        once: `p${step}`,
        author: { kind: "person", id: "other" },
        writes: [{ node: title, prop: "box", value: box(step) }],
      })
    await land(remote, {
      once: "a1",
      author: agent("run-1"),
      phase: "start",
      writes: [{ node: title, prop: "box", value: box(500) }],
    })
    await land(remote, {
      once: "a2",
      author: agent("run-1"),
      writes: [
        { node: title, prop: "box", value: box(600) },
        { node: made, prop: "type", value: "shape" },
        { node: made, prop: "parent", value: at(slide) },
      ],
    })
    await land(remote, { once: "a3", author: agent("run-1"), writes: [{ node: made, prop: "name", value: "Made" }] })
    const later = await join(remote, "open")
    asked.length = 0

    expect((await later.undoRun("run-1")).ok).toBe(true)

    expect(xOf(later.view())).toBe(30)
    expect(later.view().children.get(slide) ?? []).not.toContain(made)
    expect(Math.min(...asked)).toBeGreaterThanOrEqual(later.server().rev)
  })

  it("redoes the run with the person's redo", async () => {
    const remote = memoryDoomRemote(start)
    const mine = await join(remote, "create")
    await land(remote, {
      once: "a1",
      author: agent("run-1"),
      phase: "start",
      writes: [{ node: title, prop: "box", value: box(10) }],
    })
    await mine.catchUp()
    expect((await mine.undoRun("run-1")).ok).toBe(true)
    expect(mine.redo().ok).toBe(true)
    expect(xOf(mine.view())).toBe(10)
  })

  it("marks a run that ended where it began as undone and says nothing was kept", async () => {
    const remote = memoryDoomRemote(start)
    const mine = await join(remote, "create")
    await land(remote, {
      once: "a1",
      author: agent("run-1"),
      phase: "start",
      writes: [{ node: title, prop: "box", value: box(10) }],
    })
    await land(remote, {
      once: "a2",
      author: agent("run-1"),
      phase: "stop",
      writes: [{ node: title, prop: "box", value: box(0) }],
    })
    await mine.catchUp()

    expect(await mine.undoRun("run-1")).toMatchObject({ ok: true, kept: [] })
    expect(mine.view().runs.get("run-1")?.undone).toBe(true)
    expect(xOf(mine.view())).toBe(0)
  })

  it("names a run the log never held", async () => {
    const remote = memoryDoomRemote(start)
    const mine = await join(remote, "create")
    expect(await mine.undoRun("run-none")).toEqual({ ok: false, reason: "nothing" })
  })
})
