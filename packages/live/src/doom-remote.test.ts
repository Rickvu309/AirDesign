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
