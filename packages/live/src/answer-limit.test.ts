import * as doom from "@airdesign/doom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createDoomDeck } from "./doom-deck-open.js"
import { httpDoomRemote, memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

type Asked = { readonly path: string; readonly body: any; readonly bytes: number; readonly signal: AbortSignal }

const card = doom.nodeId("s:1")
const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [{ node: card, prop: "type", value: "deck" }],
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const later = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function network(answer: (asked: Asked) => Promise<Response>) {
  const sent: Asked[] = []
  vi.stubGlobal("fetch", (path: string, init: RequestInit) => {
    const text = init.body as string
    const signal = init.signal ?? new AbortController().signal
    const asked = { path, body: JSON.parse(text), bytes: doom.bytesOf(text), signal }
    sent.push(asked)
    return Promise.race([
      answer(asked).then(
        ({ body, headers }) => new Response(body?.pipeThrough(new TransformStream(), { signal }), { headers }),
      ),
      new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
    ])
  })
  return sent
}

const silence = () => new Promise<never>(() => undefined)
const landed = () => Response.json({ ok: true, deck: "d1", rev: 2 })
const editOf = (letters: number): doom.Edit => ({
  once: "o",
  author: { kind: "person", id: "me" },
  writes: [{ node: card, prop: "name", value: "a".repeat(letters) }],
})

async function ended(work: Promise<unknown>) {
  const from = Date.now()
  let end: { readonly ms: number; readonly error?: unknown } | undefined
  void work.then(
    () => (end = { ms: Date.now() - from }),
    (error: unknown) => (end = { ms: Date.now() - from, error }),
  )
  while (end === undefined && Date.now() - from < 900_000) await vi.advanceTimersByTimeAsync(1_000)
  return end
}

describe("a request on a connection that went silent", () => {
  it.each([
    ["edit", 12_000],
    ["since", 12_000],
    ["open", 60_000],
    ["create", 60_000],
    ["run", 60_000],
    ["runs", 60_000],
  ] as const)("gives up %s as unreached after %i ms, sooner when the tab asks again by itself", async (route, wait) => {
    network(silence)
    const remote = httpDoomRemote()
    const work = {
      edit: () => remote.edit({ deck: "d1", edit: editOf(1) }),
      open: () => remote.open({ deck: "d1" }),
      since: () => remote.since({ deck: "d1", rev: 1 }),
      create: () => remote.create({ deck: "d1" }),
      run: () => remote.run!({ deck: "d1", run: "r" }),
      runs: () => remote.runs!({ deck: "d1", runs: ["r"] }),
    }
    const end = await ended(work[route]())
    expect(end?.error).toBeInstanceOf(TypeError)
    expect(end?.error).not.toHaveProperty("status")
    expect(Math.abs((end?.ms ?? Infinity) - wait)).toBeLessThanOrEqual(1_000)
  })

  it("gives up an answer that stops halfway as unreached, never as a refusal that lasts", async () => {
    network(
      async () =>
        new Response(
          new ReadableStream({ start: (stream) => stream.enqueue(new TextEncoder().encode('{"ok":true,')) }),
        ),
    )
    const end = await ended(httpDoomRemote().edit({ deck: "d1", edit: editOf(1) }))
    expect(end?.error).toBeInstanceOf(TypeError)
    expect(end?.error).not.toHaveProperty("status")
    expect(end?.ms).toBeLessThanOrEqual(13_000)
  })

  it("holds a waiting read past the server's own 50 seconds and gives it up at a minute", async () => {
    network(async () => {
      await later(52_000)
      return Response.json({ ok: true, deck: "d1", rev: 1, edits: [] })
    })
    const held = await ended(httpDoomRemote().since({ deck: "d1", rev: 1, wait: true }))
    expect(held).toEqual({ ms: 52_000 })
    network(silence)
    const dead = await ended(httpDoomRemote().since({ deck: "d1", rev: 1, wait: true }))
    expect(dead?.error).toBeInstanceOf(TypeError)
    expect(Math.abs((dead?.ms ?? 0) - 60_000)).toBeLessThanOrEqual(100)
  })
})

describe("a slow connection that lives", () => {
  const upload = (kilobits: number) => async (asked: Asked) => {
    await later((asked.bytes * 8) / kilobits + 600)
    return landed()
  }

  it.each([1, 100_000, 950_000])("lands an edit of %i letters at 0.4 Mbit/s in one try", async (letters) => {
    const sent = network(upload(400))
    expect(await ended(httpDoomRemote().edit({ deck: "d1", edit: editOf(letters) }))).not.toHaveProperty("error")
    expect(sent).toHaveLength(1)
  })

  it("waits longer after each edit it gave up, so an answer that needs 40 seconds arrives", async () => {
    const sent = network(async () => {
      await later(40_000)
      return landed()
    })
    const remote = httpDoomRemote()
    const send = () => ended(remote.edit({ deck: "d1", edit: editOf(1) }))
    expect(await send()).toHaveProperty("error")
    expect(await send()).toHaveProperty("error")
    expect(await send()).toEqual({ ms: 40_000 })
    expect(sent).toHaveLength(3)
  })

  it("opens a deck whose answer waits 45 seconds behind the page's own fonts and pictures", async () => {
    network(async () => {
      await later(45_000)
      return Response.json({ ok: false, refusal: "deck" })
    })
    expect(await ended(httpDoomRemote().open({ deck: "d1" }))).toEqual({ ms: 45_000 })
  })

  it("reads a whole deck for as long as its bytes keep coming", async () => {
    const answer = JSON.stringify({ ok: false, refusal: "deck" })
    network(async () => {
      const bytes = new TextEncoder().encode(answer)
      let at = 0
      return new Response(
        new ReadableStream({
          async pull(stream) {
            await later(5_000)
            stream.enqueue(bytes.slice(at, at + 2))
            at += 2
            if (at >= bytes.length) stream.close()
          },
        }),
      )
    })
    const read = httpDoomRemote().open({ deck: "d1" })
    expect((await ended(read))?.ms).toBeGreaterThan(60_000)
    expect(await read).toEqual({ ok: false, refusal: "deck" })
  })
})

it("saves an edit once when the server took it and the answer was lost, and says it cannot reach AirDesign meanwhile", async () => {
  const shared = memoryDoomRemote(start)
  const lost = { answers: 1 }
  network(async ({ path, body, signal }) => {
    if (path.endsWith("/edit")) {
      const answer = await shared.edit(body)
      return lost.answers-- > 0 ? silence() : Response.json(answer)
    }
    return lost.answers > 0 && body.wait === true ? silence() : Response.json(await shared.since(body, signal))
  })
  const wire = httpDoomRemote()
  const remote: DoomRemote = { ...shared, edit: wire.edit, since: wire.since }
  const made = await createDoomDeck(remote, "lost", { client: "me", storage: memoryStorage() })
  if (!made.ok) throw new Error("open")
  const { deck } = made
  const stop = new AbortController()
  const following = deck.follow(stop.signal)
  await vi.advanceTimersByTimeAsync(1_000)
  deck.push([{ node: card, prop: "name", value: "Mine" }])
  await vi.advanceTimersByTimeAsync(1_000)
  expect(deck.status()).toEqual({ kind: "saving" })
  await vi.advanceTimersByTimeAsync(11_500)
  expect(deck.status()).toEqual({ kind: "offline" })
  await vi.advanceTimersByTimeAsync(3_000)
  expect(deck.status()).toEqual({ kind: "saved" })
  const stored = await shared.open({ deck: "lost" })
  expect(stored.ok && [stored.fold.rev, doom.propOf(stored.fold.nodes.get(card), "name")]).toEqual([2, "Mine"])
  stop.abort()
  await following
})
