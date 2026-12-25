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

async function ended(work: Promise<unknown>, most = 600_000) {
  const from = Date.now()
  let end: { readonly ms: number; readonly error?: unknown } | undefined
  void work.then(
    () => (end = { ms: Date.now() - from }),
    (error: unknown) => (end = { ms: Date.now() - from, error }),
  )
  while (end === undefined && Date.now() - from < most) await vi.advanceTimersByTimeAsync(1_000)
  return end
}

describe("a request on a connection that went silent", () => {
  it.each([
    ["edit", 12_000],
    ["since", 12_000],
    ["held", 85_000],
  ] as const)("gives up %s as unreached after %i ms", async (route, wait) => {
    network(silence)
    const remote = httpDoomRemote()
    const work = {
      edit: () => remote.edit({ deck: "d1", edit: editOf(1) }),
      since: () => remote.since({ deck: "d1", rev: 1 }),
      held: () => remote.since({ deck: "d1", rev: 1, wait: true }),
    }
    const end = await ended(work[route]())
    expect(end?.error).toBeInstanceOf(TypeError)
    expect(end?.error).not.toHaveProperty("status")
    expect(Math.abs((end?.ms ?? Infinity) - wait)).toBeLessThanOrEqual(1_000)
  })

  it.each(["open", "create", "run", "runs"] as const)(
    "leaves %s to the browser, which it never cuts",
    async (route) => {
      network(silence)
      const remote = httpDoomRemote()
      const work = {
        open: () => remote.open({ deck: "d1" }),
        create: () => remote.create({ deck: "d1" }),
        run: () => remote.run!({ deck: "d1", run: "r" }),
        runs: () => remote.runs!({ deck: "d1", runs: ["r"] }),
      }
      expect(await ended(work[route]())).toBeUndefined()
    },
  )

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
    expect(end?.ms).toBeLessThanOrEqual(263_000)
  })

  it("holds a waiting read past the server's own 75 seconds", async () => {
    network(async () => {
      await later(77_000)
      return Response.json({ ok: true, deck: "d1", rev: 1, edits: [] })
    })
    expect(await ended(httpDoomRemote().since({ deck: "d1", rev: 1, wait: true }))).toEqual({ ms: 77_000 })
  })
})

describe("the wait after a silence", () => {
  const waits = async (random: () => number, answers: number) => {
    const line = { dead: true }
    network(async () => (line.dead ? silence() : landed()))
    const remote = httpDoomRemote(random)
    const send = () => ended(remote.edit({ deck: "d1", edit: editOf(1) }))
    const grown = [await send(), await send(), await send()]
    line.dead = false
    for (let sent = 0; sent < answers; sent += 1) await send()
    line.dead = true
    return [...grown, await send()].map((end) => Math.round((end?.ms ?? 0) / 1_000))
  }

  it.each([
    [0, [12, 24, 36, 36]],
    [1, [12, 24, 36, 27]],
    [2, [12, 24, 36, 20]],
    [4, [12, 24, 36, 12]],
  ])("comes down a step with each of %i answers", async (answers, expected) => {
    const seen = await waits(() => 0, answers)
    for (const [at, wait] of expected.entries()) expect(Math.abs(seen[at]! - wait)).toBeLessThanOrEqual(1)
  })

  const stopped = async () =>
    new Response(new ReadableStream({ start: (stream) => stream.enqueue(new TextEncoder().encode("{")) }))

  it.each([
    [0, 36, "got no answer", silence],
    [1, 27, "got no answer", silence],
    [4, 12, "got no answer", silence],
    [1, 604, "got answers that stopped", stopped],
    [4, 262, "got answers that stopped", stopped],
  ] as const)(
    "after %i small answers is %i s for a small edit, though six large ones before it %s",
    async (answers, expected, _, fails) => {
      const line = { fails: true }
      network(async () => (line.fails ? fails() : landed()))
      const remote = httpDoomRemote(() => 0)
      const send = (letters: number) => ended(remote.edit({ deck: "d1", edit: editOf(letters) }), 40_000_000)
      for (let tries = 0; tries < 6; tries += 1) await send(950_000)
      line.fails = false
      for (let sent = 0; sent < answers; sent += 1) await send(1)
      line.fails = true
      expect(Math.abs((await send(1))!.ms / 1_000 - expected)).toBeLessThanOrEqual(2)
    },
  )

  it("stays 12 seconds for the first catch-up after a held question went silent", async () => {
    network(silence)
    const remote = httpDoomRemote()
    await ended(remote.since({ deck: "d1", rev: 1, wait: true }))
    const end = await ended(remote.since({ deck: "d1", rev: 1 }))
    expect(Math.abs(end!.ms - 12_000)).toBeLessThanOrEqual(1_000)
  })

  it("differs between tabs that went silent together", async () => {
    const second = await Promise.all([0, 0.25, 0.5, 0.75].map(async (random) => (await waits(() => random, 0))[1]))
    expect(new Set(second).size).toBe(4)
  })
})

describe("a slow connection that lives", () => {
  const upload =
    (kilobits: number, delay = 600) =>
    async (asked: Asked) => {
      await later((asked.bytes * 8) / kilobits + delay)
      return landed()
    }

  it.each([
    [1, 400],
    [100_000, 400],
    [950_000, 400],
    [950_000, 40],
  ])("lands an edit of %i letters at %i kbit/s in one try", async (letters, kilobits) => {
    const sent = network(upload(kilobits))
    expect(await ended(httpDoomRemote().edit({ deck: "d1", edit: editOf(letters) }))).not.toHaveProperty("error")
    expect(sent).toHaveLength(1)
  })

  it.each([
    [950_000, 30, 2],
    [950_000, 10, 3],
    [950_000, 1, 6],
    [1_000, 1, 1],
  ])("lands an edit of %i letters at %i kbit/s by try %i", async (letters, kilobits, tries) => {
    const sent = network(upload(kilobits))
    const remote = httpDoomRemote(() => 0)
    const send = () => ended(remote.edit({ deck: "d1", edit: editOf(letters) }), 20_000_000)
    let end = await send()
    while (end?.error !== undefined && sent.length < 20) end = await send()
    expect(end).not.toHaveProperty("error")
    expect(sent).toHaveLength(tries)
  })

  it("reads the largest answer at 0.4 Mbit/s in one try", async () => {
    const sent = network(async () => {
      await later(600)
      const words = new TextEncoder().encode(
        JSON.stringify({
          ok: false,
          refusal: "deck",
          why: "a".repeat(999_000),
        }),
      )
      return new Response(
        new ReadableStream({
          async start(stream) {
            await later((words.length * 8) / 400)
            stream.enqueue(words)
            stream.close()
          },
        }),
      )
    })
    const end = await ended(httpDoomRemote().since({ deck: "d1", rev: 1 }))
    expect(end).not.toHaveProperty("error")
    expect(end?.ms).toBeGreaterThan(20_000)
    expect(sent).toHaveLength(1)
  })
})

it.each([60, 300, 900])(
  "saves within 70 seconds of a silent line coming back after %i seconds, though the person kept editing",
  async (outage) => {
    const shared = memoryDoomRemote(start)
    const line = { dead: false }
    network(async ({ path, body, signal }) => {
      if (line.dead) return silence()
      return Response.json(await (path.endsWith("/edit") ? shared.edit(body) : shared.since(body, signal)))
    })
    const wire = httpDoomRemote()
    const made = await createDoomDeck({ ...shared, edit: wire.edit, since: wire.since }, "dark", {
      client: "me",
      storage: memoryStorage(),
    })
    if (!made.ok) throw new Error("open")
    const { deck } = made
    const stop = new AbortController()
    const following = deck.follow(stop.signal)
    await vi.advanceTimersByTimeAsync(1_000)
    line.dead = true
    for (let second = 0; second < outage; second += 20) {
      deck.push([{ node: card, prop: "name", value: `Typed at ${second}` }])
      await vi.advanceTimersByTimeAsync(20_000)
    }
    expect(deck.pending()).not.toEqual([])
    line.dead = false
    await vi.advanceTimersByTimeAsync(70_000)
    expect(deck.status()).toEqual({ kind: "saved" })
    const stored = await shared.open({ deck: "dark" })
    expect(stored.ok && doom.propOf(stored.fold.nodes.get(card), "name")).toBe(`Typed at ${outage - 20}`)
    stop.abort()
    await following
  },
)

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
  const made = await createDoomDeck(remote, "lost", {
    client: "me",
    storage: memoryStorage(),
  })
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
