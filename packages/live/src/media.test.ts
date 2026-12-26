import { deckRoutes } from "@airdesign/catalog"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { installIndexedDb, installParts } from "./browser-fixtures.js"
import { deleteDatabase, flushMedia, keepMedia, ownMedia, placeMedia, readMedia } from "./index.js"

const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])

async function hashOf(data: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(data)))
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

type Call = { readonly path: string; readonly body: unknown }

function server(answer: (call: Call) => Response) {
  const calls: Call[] = []
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    const call = { path, body: init?.method === "PUT" ? init.body : JSON.parse(String(init?.body ?? "null")) }
    calls.push(call)
    return answer(call)
  })
  return calls
}

const signed = { ok: true, url: "https://bucket.test/put", expires: "2026-11-12T00:00:00Z", headers: {} }

beforeEach(() => {
  installIndexedDb()
})

afterEach(async () => {
  vi.unstubAllGlobals()
  await deleteDatabase()
})

it("keeps a picture's bytes on the device first and uploads them on the next flush, retrying after a failure", async () => {
  installParts()
  const sha256 = await hashOf(bytes)
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")))
  expect(await keepMedia("deck-one", bytes)).toBe(sha256)
  expect(await flushMedia("deck-one")).toEqual({ ok: false, refused: 0 })
  expect((await readMedia("deck-one", [sha256])).get(sha256)).toEqual(bytes)
  const calls = server((call) =>
    call.path === deckRoutes.mediaUpload.path ? Response.json(signed) : new Response(null, { status: 200 }),
  )
  expect(await flushMedia("deck-one")).toEqual({ ok: true, refused: 0 })
  expect(calls.map((call) => call.path)).toEqual([deckRoutes.mediaUpload.path, "https://bucket.test/put"])
  expect(calls[0]?.body).toEqual({ deck: "deck-one", bytes: bytes.length, sha256 })
  expect(await flushMedia("deck-one")).toEqual({ ok: true, refused: 0 })
  expect(calls).toHaveLength(2)
})

it("counts an upload the bucket already holds as sent", async () => {
  installParts()
  await keepMedia("deck-two", bytes)
  server((call) =>
    call.path === deckRoutes.mediaUpload.path ? Response.json(signed) : new Response(null, { status: 412 }),
  )
  expect(await flushMedia("deck-two")).toEqual({ ok: true, refused: 0 })
})

it("fetches bytes another device uploaded, checks their hash, and keeps them for the next read", async () => {
  installParts()
  const sha256 = await hashOf(bytes)
  const calls = server((call) =>
    call.path === deckRoutes.media.path
      ? Response.json({ ok: true, url: "https://bucket.test/get", expires: "x", bytes: bytes.length, sha256 })
      : new Response(bytes),
  )
  expect((await readMedia("deck-three", [sha256])).get(sha256)).toEqual(bytes)
  expect((await readMedia("deck-three", [sha256])).get(sha256)).toEqual(bytes)
  expect(calls.filter((call) => call.path === deckRoutes.media.path)).toHaveLength(1)
})

it("leaves out bytes that have not landed or do not match their hash", async () => {
  installParts()
  const sha256 = await hashOf(bytes)
  server((call) =>
    call.path === deckRoutes.media.path
      ? Response.json({ ok: false, refusal: "missing" })
      : new Response(new Uint8Array([9])),
  )
  expect((await readMedia("deck-four", [sha256])).has(sha256)).toBe(false)
  server((call) =>
    call.path === deckRoutes.media.path
      ? Response.json({ ok: true, url: "https://bucket.test/get", expires: "x", bytes: 1, sha256 })
      : new Response(new Uint8Array([9])),
  )
  expect((await readMedia("deck-four", [sha256])).has(sha256)).toBe(false)
})

it("keeps a picture queued while an earlier picture uploads", async () => {
  installParts()
  const first = await keepMedia("during-upload", bytes)
  let enter = () => {}
  let release = () => {}
  const entered = new Promise<void>((resolve) => {
    enter = resolve
  })
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  const uploaded: string[] = []
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    if (path === deckRoutes.mediaUpload.path) {
      const body = JSON.parse(String(init?.body))
      uploaded.push(body.sha256)
      return Response.json(signed)
    }
    enter()
    await held
    return new Response(null, { status: 200 })
  })
  const flushing = flushMedia("during-upload")
  await entered
  const second = await keepMedia("during-upload", new Uint8Array([9, 8, 7]))
  release()
  expect(await flushing).toEqual({ ok: true, refused: 0 })
  expect(await flushMedia("during-upload")).toEqual({ ok: true, refused: 0 })
  expect(uploaded).toEqual([first, second])
})

it("keeps every picture queued by concurrent adds", async () => {
  installParts()
  const added = await Promise.all([
    keepMedia("concurrent-adds", bytes),
    keepMedia("concurrent-adds", new Uint8Array([9, 8, 7])),
  ])
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")))
  expect([...(await readMedia("concurrent-adds", added)).keys()]).toEqual(added)
  const calls = server((call) =>
    call.path === deckRoutes.mediaUpload.path ? Response.json(signed) : new Response(null, { status: 200 }),
  )
  expect(await flushMedia("concurrent-adds")).toEqual({ ok: true, refused: 0 })
  const uploads = calls.filter((call) => call.path === deckRoutes.mediaUpload.path)
  expect(uploads.map((call) => call.body)).toEqual(
    expect.arrayContaining(added.map((sha256) => expect.objectContaining({ sha256 }))),
  )
})

it("drops a picture the server refuses and still uploads the pictures queued after it", async () => {
  installParts()
  const refused = await keepMedia("refused-first", new Uint8Array([9, 8, 7]))
  const later = await keepMedia("refused-first", bytes)
  const calls = server((call) => {
    if (call.path !== deckRoutes.mediaUpload.path) return new Response(null, { status: 200 })
    const { sha256 } = call.body as { readonly sha256: string }
    return sha256 === refused ? Response.json({ ok: false, refusal: "limit" }) : Response.json(signed)
  })
  expect(await flushMedia("refused-first")).toEqual({ ok: true, refused: 1 })
  const uploads = calls.filter((call) => call.path === deckRoutes.mediaUpload.path)
  expect(uploads.map((call) => (call.body as { readonly sha256: string }).sha256)).toEqual([refused, later])
  expect(calls.filter((call) => call.path === signed.url)).toHaveLength(1)
  expect(await flushMedia("refused-first")).toEqual({ ok: true, refused: 0 })
  expect(calls).toHaveLength(3)
})

it("reads pictures a few at a time and hands each over as it arrives", async () => {
  installParts()
  const pictures = [1, 2, 3, 4, 5, 6].map((each) => new Uint8Array([each, each]))
  const named = new Map(await Promise.all(pictures.map(async (each) => [await hashOf(each), each] as const)))
  const hashes = [...named.keys()]
  const held = new Map<string, () => void>()
  let open = false
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    if (path === deckRoutes.media.path) {
      const { sha256 } = JSON.parse(String(init?.body)) as { readonly sha256: string }
      return Response.json({ ok: true, url: `https://bucket.test/${sha256}`, expires: "x", bytes: 2, sha256 })
    }
    const sha256 = path.slice(path.lastIndexOf("/") + 1)
    if (!open) await new Promise<void>((resolve) => held.set(sha256, resolve))
    return new Response(named.get(sha256))
  })
  const arrived: string[] = []
  const reading = readMedia("a-few-at-a-time", hashes, (sha256) => arrived.push(sha256))
  await vi.waitFor(() => expect(held.size).toBe(4))
  held.get(hashes[2]!)!()
  await vi.waitFor(() => expect(arrived).toEqual([hashes[2]]))
  await vi.waitFor(() => expect(held.size).toBe(5))
  open = true
  for (const release of held.values()) release()
  expect([...(await reading).keys()]).toEqual(hashes)
  expect(arrived).toHaveLength(6)
})

it("remembers which pictures this device added to a deck, and no other deck's", async () => {
  installParts()
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")))
  const sha256 = await keepMedia("deck-one", bytes)
  expect(await ownMedia("deck-one")).toEqual(new Set([sha256]))
  expect(await ownMedia("deck-two")).toEqual(new Set())
})

it("keeps a picture carried from another deck without counting it as this device's own", async () => {
  installParts()
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")))
  const sha256 = await keepMedia("deck-into", bytes, false)
  expect(await ownMedia("deck-into")).toEqual(new Set())
  expect((await readMedia("deck-into", [sha256])).get(sha256)).toEqual(bytes)
})

it("names a drawn picture only once the server has it, and leaves nothing queued when it does not", async () => {
  installParts()
  const sha256 = await hashOf(bytes)
  const waiting = () => new AbortController().signal
  server((call) =>
    call.path === deckRoutes.mediaUpload.path ? Response.json(signed) : new Response(null, { status: 500 }),
  )
  expect(await placeMedia("drawn", bytes, waiting())).toBeUndefined()
  server(() => Response.json({ ok: false, refusal: "missing" }))
  expect(await placeMedia("drawn", bytes, waiting())).toBeUndefined()
  const queued = server(() => new Response(null, { status: 500 }))
  expect(await flushMedia("drawn")).toEqual({ ok: true, refused: 0 })
  expect(queued).toEqual([])
  const sent = server((call) =>
    call.path === deckRoutes.mediaUpload.path ? Response.json(signed) : new Response(null, { status: 200 }),
  )
  expect(await placeMedia("drawn", bytes, waiting())).toBe(sha256)
  const after = sent.length
  expect((await readMedia("drawn", [sha256])).get(sha256)).toEqual(bytes)
  expect(sent).toHaveLength(after)
})

it("gives up on a drawn picture's upload when its time is up", async () => {
  installParts()
  vi.stubGlobal(
    "fetch",
    (_path: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        const { signal } = init ?? {}
        if (signal?.aborted) reject(signal.reason)
        signal?.addEventListener("abort", () => reject(signal.reason))
      }),
  )
  await expect(placeMedia("slow", bytes, AbortSignal.timeout(10))).rejects.toThrow()
})

it("sends a person's own picture without the mark that halves a file's room for drawn ones", async () => {
  installParts()
  const sent = server((call) =>
    call.path === deckRoutes.mediaUpload.path ? Response.json(signed) : new Response(null, { status: 200 }),
  )
  const waiting = () => AbortSignal.timeout(1000)
  await placeMedia("film", bytes, waiting(), "own")
  await placeMedia("film", bytes, waiting())
  const asked = sent.filter(({ path }) => path === deckRoutes.mediaUpload.path).map(({ body }) => body)
  expect(asked.map((body) => Reflect.get(Object(body), "drawn"))).toEqual([undefined, true])
})
