import * as Sentry from "@sentry/react"
import { afterAll, expect, it, vi } from "vitest"
import { signOutRoutes } from "@airdesign/catalog"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("", { url: "https://studio.airdesign.app/" }).window
const assign = vi.fn()
vi.stubGlobal("document", window.document)
vi.stubGlobal("window", { location: { ...window.location, assign } })
const fetch = vi.fn(async (path: string) =>
  path === signOutRoutes.session.path ? new Response("{}") : new Response(JSON.stringify({ token: "jwt" })),
)
vi.stubGlobal("fetch", fetch)

const { signOut } = await import("./sign-out")
const { messengerState, startMessenger } = await import("./messenger")
const { nameSentryPerson } = await import("./sentry-person")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

it("shuts the Messenger down, clears Intercom's cookies and forgets the Sentry person before leaving", async () => {
  nameSentryPerson({ email: "ada@example.com", name: null })
  const shutdown = vi.fn()
  await startMessenger({
    appId: "n4l1ah7n",
    color: "primary-strong",
    load: async () => ({ default: vi.fn(), show: vi.fn(), update: vi.fn(), shutdown, onUnreadCountChange: vi.fn() }),
  })
  window.document.cookie = "intercom-session-n4l1ah7n=abc; path=/"
  await signOut()
  expect(shutdown).toHaveBeenCalledOnce()
  expect(window.document.cookie).toBe("")
  expect(messengerState()).toEqual({ ready: false, unread: 0 })
  expect(Sentry.getIsolationScope().getUser()).toEqual({})
  expect(assign).toHaveBeenCalledOnce()
})
