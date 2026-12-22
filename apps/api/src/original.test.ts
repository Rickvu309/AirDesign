import { Client } from "pg"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

import { ask, signInByCode, postgresInfo, serve } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { LocalOriginalStore } from "./platform/local-original-store.js"
import { drainOriginals, queueExport } from "./doom/original.js"

const bytes = Buffer.from("a picture on the deck")
const store = new LocalOriginalStore()
const mails: Mail[] = []
let base = ""
let cookie = ""
let admin = new Client()
let sequence = 0
let close = async () => {}

async function post(path: string, body: unknown) {
  return ask(base, "POST", path, body, cookie)
}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session)
  const db = openPool(info.deck)
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const served = await serve({
    session,
    deck: db,
    listen,
    originals: store,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail: Mail) => {
      mails.push(mail)
    },
  })
  base = served.base
  cookie = await signInByCode(base, mails, "original@example.com")
  close = async () => {
    await served.close()
    await listen.close()
    await session.end()
    await db.end()
    await admin.end()
  }
})

afterAll(async () => {
  await close()
})

it("retries a failed picture deletion after storage recovers without another account request", async () => {
  const id = `drain${String(++sequence)}${String(Date.now())}`
  await post("/doom/create", { deck: id })
  const object = `media/drain/${id}/picture`
  await admin.query("insert into deck.media (key, deck, sha256, bytes) values ($1, $2, 'abc', $3)", [
    object,
    id,
    bytes.length,
  ])
  store.objects.set(object, bytes)
  await post("/decks/trash", { deck: id })
  const failing = vi.spyOn(store, "delete").mockRejectedValue(new Error("offline"))
  const logged = vi.spyOn(process.stderr, "write").mockImplementation(() => true)
  try {
    expect((await post("/decks/delete", { decks: [id] })).json).toEqual({ ok: true, deleted: [id] })
    await drainOriginals(admin, store, { batch: 1000 })
  } finally {
    failing.mockRestore()
    logged.mockRestore()
  }
  expect(await store.size(object)).toBe(bytes.length)
  await admin.query("update deck.original_delete set expires = now() - interval '1 second' where key = $1", [object])
  await drainOriginals(admin, store, { batch: 1000 })
  expect(await store.size(object)).toBeUndefined()
  expect((await admin.query("select key from deck.original_delete where key = $1", [object])).rows).toEqual([])
})

it("keeps draining the rows behind a row that always fails", async () => {
  await admin.query(
    `insert into deck.original_delete (key, owner, expires, attempted) values
     ('stuck/b', 'nobody@example.com', now() - interval '1 second', '1970-01-01'),
     ('stuck/a', 'nobody@example.com', now() - interval '1 second', '1970-01-02')`,
  )
  store.objects.set("stuck/a", bytes)
  const real = store.delete.bind(store)
  const failing = vi
    .spyOn(store, "delete")
    .mockImplementation(async (object) => (object === "stuck/b" ? Promise.reject(new Error("down")) : real(object)))
  const logged = vi.spyOn(process.stderr, "write").mockImplementation(() => true)
  try {
    await drainOriginals(admin, store, { batch: 1 })
    await drainOriginals(admin, store, { batch: 1 })
    expect(await store.size("stuck/a")).toBeUndefined()
    expect((await admin.query("select key from deck.original_delete where key like 'stuck/%'")).rows).toEqual([
      { key: "stuck/b" },
    ])
  } finally {
    failing.mockRestore()
    logged.mockRestore()
    await admin.query("delete from deck.original_delete where key like 'stuck/%'")
  }
})

it("answers the deck list without deleting a queued picture", async () => {
  const id = `listed${String(++sequence)}${String(Date.now())}`
  await post("/doom/create", { deck: id })
  const object = `media/listed/${id}/picture`
  await admin.query("insert into deck.media (key, deck, sha256, bytes) values ($1, $2, 'abc', $3)", [
    object,
    id,
    bytes.length,
  ])
  store.objects.set(object, bytes)
  await post("/decks/trash", { deck: id })
  await post("/decks/delete", { decks: [id] })
  const deleting = vi.spyOn(store, "delete")
  try {
    expect((await post("/decks/list", {})).json).toMatchObject({ ok: true })
    expect(deleting).not.toHaveBeenCalled()
  } finally {
    deleting.mockRestore()
  }
  expect(await store.size(object)).toBe(bytes.length)
})

it("deletes queued pictures several at a time", async () => {
  const keys = Array.from({ length: 6 }, (_, index) => `together/${String(index)}`)
  for (const key of keys) {
    store.objects.set(key, bytes)
    await admin.query(
      "insert into deck.original_delete (key, owner, expires) values ($1, 'nobody@example.com', now() - interval '1 second')",
      [key],
    )
  }
  const real = store.delete.bind(store)
  let running = 0
  let most = 0
  const deleting = vi.spyOn(store, "delete").mockImplementation(async (object) => {
    running += 1
    most = Math.max(most, running)
    await new Promise((resolve) => setTimeout(resolve, 20))
    running -= 1
    return real(object)
  })
  try {
    await drainOriginals(admin, store, { batch: 1000 })
  } finally {
    deleting.mockRestore()
  }
  expect(most).toBeGreaterThan(1)
  for (const key of keys) expect(await store.size(key)).toBeUndefined()
  expect((await admin.query("select key from deck.original_delete where key like 'together/%'")).rows).toEqual([])
})

it("deletes an export only once it has expired, and no other file with it", async () => {
  const owner = "exporter@example.com"
  const old = await queueExport(admin, "old.pdf", owner)
  const fresh = await queueExport(admin, "fresh.pdf", owner)
  const others = ["exports/unqueued.pdf", "media/exports/old.pdf", "exports-old.pdf"]
  for (const key of [old, fresh, ...others]) await store.write(key, bytes)
  await admin.query("update deck.original_delete set expires = now() - interval '1 second' where key = $1", [old])
  await drainOriginals(admin, store, { batch: 1000 })
  await drainOriginals(admin, store, { owner })
  expect(await store.size(old)).toBeUndefined()
  for (const key of [fresh, ...others]) expect(await store.size(key)).toBe(bytes.length)
  const left = await admin.query<{ late: boolean }>(
    "select expires > now() + interval '15 minutes' as late from deck.original_delete where owner = $1",
    [owner],
  )
  expect(left.rows).toEqual([{ late: true }])
})
