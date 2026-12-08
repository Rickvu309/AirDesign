import {
  deckFormat,
  doomRoutes,
  guestFoldPath,
  presentFoldPath,
  presentRoutes,
  shareRoutes,
  viewTools,
} from "@airdesign/catalog"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import type { Signal, Track } from "./signals/signals.js"
import { ask } from "./testing/harness.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

const seen: [string | undefined, Signal][] = []
const track: Track = (email, signal) => void seen.push([email, signal])
let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack({ track })
  owner = await stack.person("owner")
})

beforeEach(() => void seen.splice(0))

afterAll(async () => {
  await stack.close()
})

const current = { "x-airdesign-format": String(deckFormat) }
const deckClients = () => seen.filter(([, signal]) => signal.event === "deck_client")
const older = (email: string | undefined, format: string, surface: string) => [
  email,
  { event: "deck_client", properties: { format, surface } },
]

async function asTab(path: string, body: unknown, headers: Record<string, string> = {}) {
  const reply = await ask(stack.base, "POST", path, body, owner.cookie, headers)
  expect(reply.status).toBe(200)
  return reply.json as Record<string, any>
}

async function connected(): Promise<Client> {
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: owner.cookie } },
    }),
  )
  return client
}

it("counts nothing for a tab on this code, and each request from a tab with no number or a lower one", async () => {
  const deck = await stack.deckOf(owner)
  seen.splice(0)
  const opened = await asTab(doomRoutes.open.path, { deck }, current)
  await asTab(doomRoutes.since.path, { deck, rev: opened.rev }, current)
  expect(deckClients()).toEqual([])

  await asTab(doomRoutes.open.path, { deck })
  await asTab(doomRoutes.since.path, { deck, rev: opened.rev })
  await asTab(doomRoutes.open.path, { deck }, { "x-airdesign-format": String(deckFormat - 1) })
  await asTab(doomRoutes.open.path, { deck }, { "x-airdesign-format": String(deckFormat + 1) })
  expect(deckClients()).toEqual([
    older(owner.email, "none", "app"),
    older(owner.email, "none", "app"),
    older(owner.email, String(deckFormat - 1), "app"),
  ])
})

it("counts a visitor with no account on the present and guest links without naming anyone", async () => {
  const deck = await stack.deckOf(owner)
  const { token } = await stack.post(presentRoutes.link.path, { deck, on: true }, owner)
  await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-view" }, owner)
  seen.splice(0)
  expect((await ask(stack.base, "GET", presentFoldPath(token), undefined, undefined, current)).status).toBe(200)
  expect((await ask(stack.base, "GET", guestFoldPath(deck), undefined, undefined, current)).status).toBe(200)
  expect(deckClients()).toEqual([])
  expect((await ask(stack.base, "GET", presentFoldPath(token))).status).toBe(200)
  expect((await ask(stack.base, "GET", guestFoldPath(deck))).status).toBe(200)
  expect(deckClients()).toEqual([older(undefined, "none", "present"), older(undefined, "none", "guest")])
})

it("counts the chat deck view by the number it sends, and never an agent", async () => {
  const agent = await connected()
  const app = await connected()
  try {
    const made = await agent.callTool({
      name: "airdesign_execute",
      arguments: { script: 'createDeck({ name: "Seen" })' },
    })
    const { deck } = made.structuredContent as { deck: string }
    expect(deckClients()).toEqual([])

    const opened = await app.callTool({ name: viewTools.open, arguments: { deck, format: deckFormat } })
    expect(opened.structuredContent).toMatchObject({ ok: true, format: deckFormat })
    expect(deckClients()).toEqual([])
    const old = await app.callTool({ name: viewTools.open, arguments: { deck } })
    expect(old.structuredContent).toMatchObject({ ok: true })
    expect(deckClients()).toEqual([older(owner.email, "none", "chat")])
  } finally {
    await agent.close()
    await app.close()
  }
})
