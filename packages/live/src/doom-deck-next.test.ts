import { doomRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { card, frame, id, nudge, placed, retyped, start, title, words, xOf } from "./testing/offline-tabs.js"

type Body = Parameters<DoomRemote["edit"]>[0]
type Fault = (body: Body, land: () => ReturnType<DoomRemote["edit"]>) => ReturnType<DoomRemote["edit"]>
type Server = "new" | "old"

const wire = (raw: unknown) => JSON.parse(JSON.stringify(raw)) as Record<string, unknown>

const strict = ({ next }: Body) =>
  next === undefined ? undefined : ({ ok: false, refusal: "field", field: "next" } as const)

async function room(server: Server = "new") {
  const memory = memoryDoomRemote(start)
  const line: { off: boolean; server: Server; fault: Fault | undefined } = { off: false, server, fault: undefined }
  const sent: { edits: number; catchUps: number; bodies: Body[] } = { edits: 0, catchUps: 0, bodies: [] }
  const wired: DoomRemote = {
    ...memory,
    async since(body, signal) {
      if (line.off) throw new TypeError("offline")
      if (signal === undefined) sent.catchUps += 1
      return memory.since(body, signal)
    },
    async edit(asked) {
      if (line.off) throw new TypeError("offline")
      const body = wire(asked) as Body
      sent.edits += 1
      sent.bodies.push(body)
      const land = async () => {
        if (line.server === "old") {
          const answer = strict(body) ?? (await memory.edit(body))
          return doomRoutes.edit.result(wire({ ...answer, next: undefined }))
        }
        const read = doomRoutes.edit.read(body)
        return doomRoutes.edit.result(wire(read.ok ? await memory.edit(read as unknown as Body) : read))
      }
      return line.fault === undefined ? land() : line.fault(body, land)
    },
  }
  const join = async (client: string, how: typeof openDoomDeck, remote: DoomRemote) => {
    let next = 0
    const opened = await how(remote, "next", {
      once: () => `${client}-${String((next += 1))}`,
      client,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const mine = await join("a", createDoomDeck, wired)
  const theirs = await join("b", openDoomDeck, memory)
  const landed = async () => {
    const log = await memory.since({ deck: mine.deck, rev: 1 })
    return log.ok ? (log.edits as readonly doom.Landed[]) : []
  }
  const back = async () => {
    line.off = false
    sent.edits = 0
    sent.catchUps = 0
    sent.bodies = []
    return mine.sync()
  }
  return { line, sent, mine, theirs, landed, back }
}

type Room = Awaited<ReturnType<typeof room>>

const onces = (edits: readonly { readonly once: string }[]) => edits.map(({ once }) => once)

function moves({ mine }: Room, count: number, from = 1) {
  for (let x = from; x < from + count; x += 1) expect(mine.push(nudge(x)).ok).toBe(true)
}

describe("edits that wait together", () => {
  it("lands 100 edits in 4 requests, one revision each and in the order they were made", async () => {
    const opened = await room()
    opened.line.off = true
    moves(opened, 100)
    const made = onces(opened.mine.pending())
    expect(await opened.back()).toEqual({ ok: true })
    expect(onces(await opened.landed())).toEqual(made)
    expect(opened.mine.pending()).toEqual([])
    expect(opened.mine.view()).toEqual(opened.mine.server())
    expect(opened.sent.edits).toBe(3)
    expect(opened.sent.catchUps).toBeLessThanOrEqual(3)
  })

  it("keeps one undo step for each edit", async () => {
    const opened = await room()
    opened.line.off = true
    moves(opened, 5)
    await opened.back()
    for (const x of [4, 3, 2, 1, 0]) {
      expect(opened.mine.undo().ok).toBe(true)
      expect(xOf(opened.mine.view())).toBe(x)
    }
    expect(await opened.mine.sync()).toEqual({ ok: true })
    expect(xOf(opened.mine.server())).toBe(0)
  })

  it("sends an undo, and an edit made on it, alone", async () => {
    const opened = await room()
    opened.line.off = true
    moves(opened, 3)
    expect(opened.mine.undo().ok).toBe(true)
    moves(opened, 2, 10)
    expect(await opened.back()).toEqual({ ok: true })
    expect(
      opened.sent.bodies.map(({ edit, next }) => [edit.once, ...onces((next ?? []).map((each) => each.edit))]),
    ).toEqual([["a-1"], ["a-2", "a-3"], ["a-4"], ["a-5", "a-6"]])
    expect(xOf(opened.mine.server())).toBe(11)
  })

  it("sends an edit guarded by what it read alone", async () => {
    const opened = await room()
    opened.line.off = true
    moves(opened, 2)
    const read = opened.mine.view()
    expect(opened.mine.push([{ node: frame, prop: "name", value: "Read" }], { read }).ok).toBe(true)
    moves(opened, 1, 9)
    expect(await opened.back()).toEqual({ ok: true })
    expect(opened.sent.bodies.map(({ next }) => next?.length ?? 0)).toEqual([0, 0, 0, 0])
    expect(opened.mine.notices()).toEqual([])
  })

  it("sends one edit first after a failed catch-up, and catches up with the others before it sends more", async () => {
    const opened = await room()
    const { line, sent, mine, theirs } = opened
    line.off = true
    moves(opened, 6)
    line.fault = async (_, land) => {
      const answer = await land()
      line.off = true
      return answer
    }
    expect(await opened.back()).toEqual({ ok: false, reason: "offline" })
    expect(sent.bodies.map(({ next }) => next?.length ?? 0)).toEqual([0])
    expect(mine.pending()).toHaveLength(6)
    line.fault = undefined
    expect(theirs.push([{ node: title, prop: "name", value: "Theirs" }]).ok).toBe(true)
    await theirs.sync()
    expect(await opened.back()).toEqual({ ok: true })
    expect(sent.bodies.map(({ next }) => next?.length ?? 0)).toEqual([0, 4])
    expect(await opened.landed()).toHaveLength(7)
  })

  it("sends no list past 60 KB, so a slow link always finishes one", async () => {
    const opened = await room()
    opened.line.off = true
    for (let at = 0; at < 20; at += 1)
      expect(
        opened.mine.push([{ node: title, prop: "text", value: words(`${String(at)} ${"a".repeat(7_000)}`) }]).ok,
      ).toBe(true)
    expect(await opened.back()).toEqual({ ok: true })
    expect(await opened.landed()).toHaveLength(20)
    expect(opened.sent.bodies.map((body) => (body.next?.length ?? 0) + 1)).toEqual([1, 8, 8, 3])
    expect(Math.max(...opened.sent.bodies.map((body) => doom.bytesOf(JSON.stringify(body))))).toBeLessThan(62_000)
  })
})

const stories: Readonly<Record<string, (opened: Room) => Promise<void> | void>> = {
  "nobody else": () => undefined,
  "another person's edit before the list": async ({ theirs }) => {
    theirs.push([{ node: frame, prop: "name", value: "Theirs" }])
    await theirs.sync()
  },
  "another person moving the same layer": async ({ theirs }) => {
    theirs.push(nudge(500))
    await theirs.sync()
  },
  "a layer deleted under the list": async ({ theirs }) => {
    theirs.push([{ node: card, prop: "parent", value: null }])
    await theirs.sync()
  },
  "another person's words under the list": async ({ theirs }) => {
    theirs.push([retyped])
    await theirs.sync()
  },
}

describe("a refusal in a list", () => {
  it.each(Object.entries(stories))("ends as edits sent one at a time do, with %s", async (_name, meanwhile) => {
    const ends = []
    for (const server of ["new", "old"] as const) {
      const opened = await room(server)
      const { mine, line } = opened
      expect(mine.push(nudge(1)).ok).toBe(true)
      expect(await mine.sync()).toEqual({ ok: true })
      line.off = true
      moves(opened, 2, 2)
      mine.push([{ node: title, prop: "text", value: words("Mine") }])
      const made = mine.mint()
      mine.push([
        { node: made, prop: "type", value: "shape" },
        { node: made, prop: "parent", value: { id: frame, at: doom.orderKeyBetween(null, null) } },
        { node: made, prop: "box", value: placed(1) },
      ])
      mine.push([{ node: made, prop: "box", value: placed(2) }])
      moves(opened, 2, 6)
      await meanwhile(opened)
      expect(await opened.back()).toEqual({ ok: true })
      expect(mine.pending()).toEqual([])
      const undone = mine.undo().ok
      await mine.sync()
      ends.push({
        notices: mine.notices(),
        onces: onces(await opened.landed()),
        nodes: doom.foldToJson(mine.server()),
        undone,
      })
    }
    expect(ends[0]).toEqual(ends[1])
  })

  it("stops at the refused edit, tells it once, and lands the edits after it that stand without it", async () => {
    const opened = await room()
    const { mine } = opened
    opened.line.off = true
    moves(opened, 3)
    const lost = opened.mine.pending()[1]!.once
    let refusals = 0
    opened.line.fault = async (body, land) => {
      const all = [body.edit, ...(body.next ?? []).map((each) => each.edit)]
      const at = all.findIndex((edit) => edit.once === lost)
      if (at < 0) return land()
      refusals += 1
      return { ok: false, refusal: "edit", refused: "shape", node: card, prop: "box" }
    }
    expect(await opened.back()).toEqual({ ok: true })
    expect(mine.notices()).toEqual([{ once: lost, refused: "shape", node: card, prop: "box" }])
    expect(refusals).toBe(2)
    expect(onces(await opened.landed())).toEqual(["a-1", "a-3"])
  })
})

describe("a deploy", () => {
  it("never sends a list to a server that did not say it takes one", async () => {
    const opened = await room("old")
    opened.line.off = true
    moves(opened, 10)
    expect(await opened.back()).toEqual({ ok: true })
    expect(opened.sent.bodies.every((body) => !("next" in body))).toBe(true)
    expect(await opened.landed()).toHaveLength(10)
  })

  it("goes back to one at a time, and drops nothing, when the server is rolled back between two requests", async () => {
    const opened = await room()
    opened.line.off = true
    moves(opened, 7)
    opened.line.fault = async (_body, land) => {
      const answer = await land()
      opened.line.server = "old"
      return answer
    }
    expect(await opened.back()).toEqual({ ok: true })
    expect(opened.mine.notices()).toEqual([])
    expect(opened.sent.bodies.map((body) => body.next?.length ?? 0)).toEqual([0, 5, 0, 0, 0, 0, 0, 0])
    expect(await opened.landed()).toHaveLength(7)
  })
})

describe("a connection that drops in a list", () => {
  it.each([0, 1, 4, 9])("lands each edit once and in order when the server took %i more edits first", async (took) => {
    const opened = await room()
    expect(opened.mine.push(nudge(1)).ok).toBe(true)
    expect(await opened.mine.sync()).toEqual({ ok: true })
    opened.line.off = true
    moves(opened, 10, 2)
    const made = onces(opened.mine.pending())
    let drops = 0
    opened.line.fault = async (body, land) => {
      if (body.next === undefined || drops > 0) return land()
      drops += 1
      const cut = body.next.slice(0, took) as NonNullable<Body["next"]>
      ;(body as { next: unknown }).next = cut
      await land()
      throw new TypeError("connection lost")
    }
    expect(await opened.back()).toEqual({ ok: false, reason: "offline" })
    expect(await opened.mine.sync()).toEqual({ ok: true })
    expect(drops).toBe(1)
    expect(onces(await opened.landed())).toEqual(["a-1", ...made])
    expect(opened.mine.notices()).toEqual([])
    expect(xOf(opened.mine.server())).toBe(11)
    expect(opened.mine.undo().ok).toBe(true)
    expect(xOf(opened.mine.view())).toBe(10)
  })

  it("keeps the order when the server is still landing a list the tab gave up on", async () => {
    const opened = await room()
    expect(opened.mine.push(nudge(1)).ok).toBe(true)
    expect(await opened.mine.sync()).toEqual({ ok: true })
    opened.line.off = true
    moves(opened, 10, 2)
    const made = onces(opened.mine.pending())
    let late: Promise<unknown> | undefined
    opened.line.fault = async (body, land) => {
      if (body.next === undefined || late !== undefined) return land()
      late = land()
      throw new TypeError("gave up")
    }
    expect(await opened.back()).toEqual({ ok: false, reason: "offline" })
    expect(await opened.mine.sync()).toEqual({ ok: true })
    await late
    expect(onces(await opened.landed())).toEqual(["a-1", ...made])
    expect(opened.mine.notices()).toEqual([])
  })
})

it("takes the title's following name with the words it follows", async () => {
  const opened = await room()
  opened.line.off = true
  moves(opened, 2)
  expect(opened.mine.push([{ node: id("q:1"), prop: "name", value: "Board pack" }]).ok).toBe(true)
  expect(await opened.back()).toEqual({ ok: true })
  expect(doom.propOf(opened.mine.server().nodes.get(id("q:1")), "name")).toBe("Board pack")
  expect(opened.sent.edits).toBe(2)
})
