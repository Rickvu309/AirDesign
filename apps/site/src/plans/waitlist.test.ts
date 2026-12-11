import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { busyFor, joinWaitlist, leaveTokenKey, leaveWaitlist, readLeaveToken, waitlistCopy } from "./waitlist"

const token = "a".repeat(43)
let entries = new Map<string, string>()
let sent: { path: string; body: unknown }[] = []

function answer(status: number, body: object) {
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    sent.push({ path, body: JSON.parse(String(init.body)) })
    return new Response(JSON.stringify(body), { status })
  })
}

beforeEach(() => {
  entries = new Map()
  sent = []
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it("joins with the address written the way sign-in writes it, and keeps only the leave token", async () => {
  answer(200, { ok: true, token })
  expect(await joinWaitlist("", "  Ada@Example.com ")).toEqual({ joined: true })
  expect(sent).toEqual([{ path: "/waitlist/join", body: { email: "ada@example.com" } }])
  expect([...entries]).toEqual([[leaveTokenKey, token]])
})

it("answers a bad address with one sentence and sends nothing", async () => {
  answer(200, { ok: true, token })
  expect(await joinWaitlist("", "ada")).toEqual({ joined: false, message: waitlistCopy.refused, badAddress: true })
  expect(sent).toEqual([])
})

it("says how long to wait when the server is busy, and how to retry when it fails", async () => {
  answer(429, { ok: false, refusal: "busy", minutes: 1 })
  expect(await joinWaitlist("", "ada@example.com")).toEqual({ joined: false, message: busyFor(1), badAddress: false })
  expect(busyFor(1)).toBe("Unable to join right now. Try again in 1 minute.")
  expect(busyFor(42)).toBe("Unable to join right now. Try again in 42 minutes.")
  answer(500, {})
  expect(await joinWaitlist("", "ada@example.com")).toEqual({
    joined: false,
    message: waitlistCopy.failed,
    badAddress: false,
  })
  vi.stubGlobal("fetch", async () => {
    throw new TypeError("offline")
  })
  expect(await joinWaitlist("", "ada@example.com")).toEqual({
    joined: false,
    message: waitlistCopy.failed,
    badAddress: false,
  })
  expect(entries.size).toBe(0)
})

it("leaves with the kept token, forgets it, and keeps it when the server cannot be reached", async () => {
  entries.set(leaveTokenKey, token)
  vi.stubGlobal("fetch", async () => {
    throw new TypeError("offline")
  })
  expect(await leaveWaitlist("")).toBe(false)
  expect(readLeaveToken()).toBe(token)
  answer(200, { ok: true })
  expect(await leaveWaitlist("")).toBe(true)
  expect(sent).toEqual([{ path: "/waitlist/leave", body: { token } }])
  expect(readLeaveToken()).toBeNull()
})

it("renders as not joined when storage is blocked", async () => {
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new Error("blocked")
    },
    setItem: () => {
      throw new Error("blocked")
    },
    removeItem: () => {
      throw new Error("blocked")
    },
  })
  expect(readLeaveToken()).toBeNull()
  answer(200, { ok: true, token })
  expect(await joinWaitlist("", "ada@example.com")).toEqual({ joined: true })
})
