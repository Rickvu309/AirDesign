import { readDeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { foldCaught, followDoom } from "./doom-follow.js"
import type { DoomRemote } from "./doom-remote.js"

const read = readDeckId("follow")
if (!read.ok) throw new Error("deck")
const deck = read.deck
const caught = { ok: true, deck, rev: doom.rev(1), edits: [] } as const

function following(since: DoomRemote["since"]) {
  const stop = new AbortController()
  const resync = vi.fn(async () => true)
  const leave = vi.fn(async () => "gone" as const)
  const { shown } = followDoom({
    deck,
    remote: { since },
    revision: () => doom.rev(1),
    leave,
    resync,
    apply: () => true,
    tell: () => undefined,
  })
  return { stop, resync, leave, start: () => shown.follow(stop.signal) }
}

afterEach(() => vi.useRealTimers())

describe("following a deck after errors", () => {
  it("leaves once the server says the person no longer has access", async () => {
    const client = following(async () => ({ ok: false, refusal: "owner" }))
    await client.start()
    expect(client.leave).toHaveBeenCalledOnce()
  })

  it.each(["session", "payload", "cursor", "server", "connection"] as const)(
    "backs off repeated %s errors up to thirty seconds and cancels the wait on close",
    async (refusal) => {
      vi.useFakeTimers()
      const since = vi.fn<DoomRemote["since"]>(async () => {
        if (since.mock.calls.length > 7) client.stop.abort()
        if (refusal === "connection") throw new TypeError("connection lost")
        return { ok: false, refusal }
      })
      const client = following(since)
      const done = client.start()
      try {
        await vi.advanceTimersByTimeAsync(0)
        expect(since).toHaveBeenCalledTimes(1)
        for (const [index, delay] of [2_000, 4_000, 8_000, 16_000, 30_000, 30_000].entries()) {
          await vi.advanceTimersByTimeAsync(delay - 1)
          expect(since).toHaveBeenCalledTimes(index + 1)
          await vi.advanceTimersByTimeAsync(1)
          expect(since).toHaveBeenCalledTimes(index + 2)
        }
        expect(client.resync).toHaveBeenCalledTimes(refusal === "cursor" ? 7 : 0)
      } finally {
        client.stop.abort()
        expect(vi.getTimerCount()).toBe(0)
        await vi.advanceTimersByTimeAsync(0)
      }
      expect(await done).toBe("stopped")
      expect(vi.getTimerCount()).toBe(0)
      expect(since).toHaveBeenCalledTimes(7)
    },
  )

  it("resets the delay after recovery and resumes held polls", async () => {
    vi.useFakeTimers()
    const since = vi.fn<DoomRemote["since"]>(async () => ({ ok: false, refusal: "server" }))
    since.mockResolvedValueOnce({ ok: false, refusal: "server" })
    since.mockResolvedValueOnce({ ok: false, refusal: "server" })
    since.mockResolvedValueOnce(caught)
    const client = following(since)
    const done = client.start()
    try {
      await vi.advanceTimersByTimeAsync(6_000)
      expect(since).toHaveBeenCalledTimes(4)
      expect(since.mock.calls[3]?.[0].wait).toBe(true)
      await vi.advanceTimersByTimeAsync(1_999)
      expect(since).toHaveBeenCalledTimes(4)
      await vi.advanceTimersByTimeAsync(1)
      expect(since).toHaveBeenCalledTimes(5)
    } finally {
      client.stop.abort()
      expect(vi.getTimerCount()).toBe(0)
      await vi.advanceTimersByTimeAsync(0)
    }
    expect(await done).toBe("stopped")
  })

  it("leaves a deleted deck without retrying", async () => {
    const since = vi.fn<DoomRemote["since"]>(async () => ({ ok: false, refusal: "deck" }))
    const client = following(since)
    expect(await client.start()).toBe("gone")
    expect(since).toHaveBeenCalledTimes(1)
    expect(client.leave).toHaveBeenCalledOnce()
  })
})

describe("folding caught edits", () => {
  it("watches no edit of a batch it cannot fold, so a retried batch records each run edit once", () => {
    const first = doom.applyEdit(doom.emptyDoom, {
      once: "start",
      author: { kind: "person", id: "start" },
      rev: doom.rev(1),
      writes: [{ node: doom.nodeId("s:1"), prop: "type", value: "deck" }],
    })
    if (doom.isRefusal(first)) throw new Error("start")
    const run = { once: "a1", author: { kind: "agent", id: "aira", run: "run-1" }, phase: "start", rev: 2, writes: [] }
    const watched: string[] = []
    const watch = (_run: string | undefined, read: doom.Landed) => watched.push(read.once)

    expect(foldCaught(first, [run, { rev: 3 }], watch)).toBeUndefined()
    expect(foldCaught(first, [run], watch)?.rev).toBe(2)

    expect(watched).toEqual(["a1"])
  })
})
