import { afterEach, expect, it, vi } from "vitest"
import { intercomTokenRoute } from "@airdesign/catalog"
import {
  loadMessengerSdk,
  messengerState,
  showMessenger,
  startMessenger,
  stopMessenger,
  subscribeMessenger,
  updateMessenger,
  type MessengerSdk,
} from "./messenger"

const module = "jsdom"
const { JSDOM } = await import(module)

function fakeSdk() {
  const unread: ((count: number) => void)[] = []
  const sdk = {
    default: vi.fn(),
    show: vi.fn(),
    update: vi.fn(),
    shutdown: vi.fn(),
    onUnreadCountChange: vi.fn((callback: (count: number) => void) => {
      unread.push(callback)
    }),
  }
  return { sdk: sdk satisfies MessengerSdk, unread }
}

function answering(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }))
}

const page = () => new JSDOM("", { url: "https://studio.airdesign.app/" }).window.document

afterEach(() => stopMessenger(page()))

it("does nothing without an App ID", async () => {
  const send = answering(200, { token: "jwt" })
  const { sdk } = fakeSdk()
  const load = vi.fn(async () => sdk)
  await startMessenger({ appId: undefined, color: "primary-strong", send, load })
  await startMessenger({ appId: "", color: "primary-strong", send, load })
  expect(send).not.toHaveBeenCalled()
  expect(load).not.toHaveBeenCalled()
  expect(messengerState()).toEqual({ ready: false, unread: 0 })
})

it.each([
  [404, {}],
  [401, { ok: false, refusal: "session" }],
  [200, { token: 7 }],
  [200, "<!doctype html>"],
])("never loads Intercom when the token route answers %i %j", async (status, body) => {
  const { sdk } = fakeSdk()
  const load = vi.fn(async () => sdk)
  await startMessenger({ appId: "n4l1ah7n", color: "primary-strong", send: answering(status, body), load })
  expect(load).not.toHaveBeenCalled()
  expect(messengerState().ready).toBe(false)
})

it("never loads Intercom when the token route cannot be reached", async () => {
  const { sdk } = fakeSdk()
  const load = vi.fn(async () => sdk)
  const send = vi.fn(async () => Promise.reject(new TypeError("offline")))
  await startMessenger({ appId: "n4l1ah7n", color: "primary-strong", send, load })
  expect(load).not.toHaveBeenCalled()
})

it("boots the hidden-launcher Messenger with the signed token and the brand colour", async () => {
  const send = answering(200, { token: "header.claims.signature" })
  const { sdk, unread } = fakeSdk()
  const seen: { ready: boolean; unread: number }[] = []
  const stop = subscribeMessenger(() => seen.push(messengerState()))
  await startMessenger({ appId: "n4l1ah7n", color: "primary-strong", send, load: async () => sdk })
  expect(send).toHaveBeenCalledWith(intercomTokenRoute.path, {
    method: intercomTokenRoute.method,
    credentials: "same-origin",
  })
  expect(sdk.default).toHaveBeenCalledExactlyOnceWith({
    app_id: "n4l1ah7n",
    region: "us",
    hide_default_launcher: true,
    intercom_user_jwt: "header.claims.signature",
    action_color: "primary-strong",
    background_color: "primary-strong",
    theme_mode: "light",
  })
  expect(messengerState()).toEqual({ ready: true, unread: 0 })
  unread[0]?.(2)
  expect(messengerState()).toEqual({ ready: true, unread: 2 })
  expect(seen).toEqual([
    { ready: true, unread: 0 },
    { ready: true, unread: 2 },
  ])
  stop()
  await startMessenger({ appId: "n4l1ah7n", color: "primary-strong", send, load: async () => sdk })
  expect(sdk.default).toHaveBeenCalledOnce()
})

it("opens and updates the Messenger only once it has booted", async () => {
  const { sdk } = fakeSdk()
  showMessenger()
  updateMessenger(true)
  await startMessenger({
    appId: "n4l1ah7n",
    color: "primary-strong",
    send: answering(200, { token: "jwt" }),
    load: async () => sdk,
  })
  showMessenger()
  updateMessenger(true)
  expect(sdk.show).toHaveBeenCalledOnce()
  expect(sdk.update).toHaveBeenCalledOnce()
})

it("tells Intercom nothing about a page it stays off on, such as a present link", async () => {
  const { sdk } = fakeSdk()
  await startMessenger({
    appId: "n4l1ah7n",
    color: "primary-strong",
    send: answering(200, { token: "jwt" }),
    load: async () => sdk,
  })
  updateMessenger(false)
  expect(sdk.update).not.toHaveBeenCalled()
})

it("shuts the Messenger down on a page whose address opens a deck or template, and starts it again after", async () => {
  const { sdk } = fakeSdk()
  const start = () =>
    startMessenger({
      appId: "n4l1ah7n",
      color: "primary-strong",
      send: answering(200, { token: "jwt" }),
      load: async () => sdk,
    })
  await start()
  updateMessenger(false)
  expect(sdk.shutdown).toHaveBeenCalledOnce()
  expect(messengerState().ready).toBe(false)
  await start()
  expect(sdk.default).toHaveBeenCalledTimes(2)
  expect(messengerState().ready).toBe(true)
})

it("never boots a Messenger whose start finishes after the person moved to such a page", async () => {
  const { sdk } = fakeSdk()
  let loaded = (_: MessengerSdk) => {}
  const starting = startMessenger({
    appId: "n4l1ah7n",
    color: "primary-strong",
    send: answering(200, { token: "jwt" }),
    load: () => new Promise<MessengerSdk>((resolve) => (loaded = resolve)),
  })
  await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
  updateMessenger(false)
  loaded(sdk)
  await starting
  expect(sdk.default).not.toHaveBeenCalled()
  expect(messengerState().ready).toBe(false)
})

it("shuts the Messenger down and clears Intercom's cookies on sign-out", async () => {
  const { sdk } = fakeSdk()
  await startMessenger({
    appId: "n4l1ah7n",
    color: "primary-strong",
    send: answering(200, { token: "jwt" }),
    load: async () => sdk,
  })
  const document = page()
  document.cookie = "intercom-session-n4l1ah7n=abc; path=/"
  document.cookie = "intercom-device-id-n4l1ah7n=def; path=/"
  document.cookie = "airdesign.account=keep; path=/"
  stopMessenger(document)
  expect(sdk.shutdown).toHaveBeenCalledOnce()
  expect(document.cookie).toBe("airdesign.account=keep")
  expect(messengerState()).toEqual({ ready: false, unread: 0 })
  showMessenger()
  expect(sdk.show).not.toHaveBeenCalled()
})

it("finds the SDK's functions in the real package, whichever way the bundler wraps it", async () => {
  const sdk = await loadMessengerSdk()
  for (const name of ["default", "show", "update", "shutdown", "onUnreadCountChange"] as const)
    expect(typeof sdk[name]).toBe("function")
  const wrapped = await loadMessengerSdk(async () => ({ default: sdk }))
  expect(wrapped).toBe(sdk)
  await expect(loadMessengerSdk(async () => ({ default: {} }))).rejects.toThrow()
})
