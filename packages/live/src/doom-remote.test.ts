import { afterEach, expect, it, vi } from "vitest"
import { httpDoomRemote } from "./doom-remote.js"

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
