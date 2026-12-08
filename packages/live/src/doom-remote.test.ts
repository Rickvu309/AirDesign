import { deckFormat } from "@airdesign/catalog"
import { afterEach, expect, it, vi } from "vitest"
import { httpDoomRemote, memoryDoomRemote } from "./doom-remote.js"

afterEach(() => vi.unstubAllGlobals())

const edit = { once: "o", author: { kind: "person", id: "me" }, writes: [] } as const

it("fails to reach AirDesign when something in between answers an edit with its own error page", async () => {
  vi.stubGlobal("fetch", async () => new Response("<html>Forbidden</html>", { status: 403 }))
  await expect(httpDoomRemote().edit({ deck: "d1", edit })).rejects.toThrow(TypeError)
})

it("reads AirDesign's own refusal from a 4xx answer", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ ok: false, refusal: "owner" }, { status: 403 }))
  expect(await httpDoomRemote().edit({ deck: "d1", edit })).toEqual({ ok: false, refusal: "owner" })
})

it("rejects a held poll that is aborted, as fetch does, in the memory remote too", async () => {
  const start = { once: "start", author: { kind: "person", id: "me" }, writes: [] } as const
  const remote = memoryDoomRemote(start)
  const created = await remote.create({ deck: "held" })
  if (!created.ok) throw new Error("create")
  const stop = new AbortController()
  const held = remote.since({ deck: created.deck, rev: created.rev, wait: true }, stop.signal)
  stop.abort()
  await expect(held).rejects.toMatchObject({ name: "AbortError" })
  await expect(remote.since({ deck: created.deck, rev: created.rev }, stop.signal)).rejects.toMatchObject({
    name: "AbortError",
  })
})

it("names this code's deck format on every request, an offline edit sent later included", async () => {
  const sent: (string | null)[] = []
  vi.stubGlobal("fetch", async (_path: string, init: RequestInit) => {
    sent.push(new Headers(init.headers).get("x-airdesign-format"))
    return Response.json({ ok: false, refusal: "owner" })
  })
  const remote = httpDoomRemote()
  await remote.create({ deck: "d1" })
  await remote.open({ deck: "d1" })
  await remote.since({ deck: "d1", rev: 0 })
  await remote.run?.({ deck: "d1", run: "r" })
  await remote.screenshots?.({ deck: "d1", rev: 0, screenshots: { keys: [], images: [] } as never })
  const queued = { deck: "d1", edit }
  await remote.edit(queued)
  expect(sent).toEqual(Array.from({ length: 6 }, () => String(deckFormat)))
})
