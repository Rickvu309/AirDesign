import { mkdtempSync, rmSync } from "node:fs"
import { createServer, type IncomingMessage, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"

import { forwardSecretHeader, signInRoutes, visitorAddressHeader } from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import { serveFront, shelf } from "./front.js"
import { DeckListen, openPool } from "./index.js"
import { machineAddresses, peerHeaders, selfHostEnvironment } from "./platform/self-host-environment.js"
import { routes } from "./server.js"
import { ask, postgresInfo, serve } from "./testing/harness.js"

const folder = mkdtempSync(path.join(tmpdir(), "self-host-sign-in-"))
const closers: (() => Promise<void>)[] = []
let base = ""
let admin = ""
let secret = ""

beforeAll(async () => {
  const env = selfHostEnvironment({ FILES_FOLDER: path.join(folder, "files") })
  secret = env.FORWARD_SECRET ?? ""
  const info = await postgresInfo()
  admin = info.admin
  const session = openPool(info.session, "self-host-sign-in")
  const deck = openPool(info.deck, "self-host-sign-in-deck")
  const listen = new DeckListen(info.listen)
  const api = await serve({
    session,
    deck,
    listen,
    publicOrigin: "http://localhost:3000",
    siteOrigin: "http://localhost:3000",
    forwardSecret: secret,
    send: async () => {},
  })
  const machine = machineAddresses("")
  const door = {
    web: shelf(path.join(folder, "web")),
    site: shelf(path.join(folder, "site")),
    apiPaths: new Set(routes.map((route) => route.path)),
    api: {
      port: Number(new URL(api.base).port),
      headers: (req: IncomingMessage) => peerHeaders(machine, secret, req.socket.remoteAddress, req.headers),
    },
  }
  const front: Server = createServer((req, res) => serveFront(door, req, res))
  await new Promise<void>((resolve) => front.listen(0, "127.0.0.1", resolve))
  base = `http://127.0.0.1:${String((front.address() as AddressInfo).port)}`
  closers.push(
    async () => {
      front.close()
      front.closeAllConnections()
    },
    () => api.close(),
    () => listen.close(),
    () => session.end(),
    () => deck.end(),
  )
})

afterAll(async () => {
  for (const close of closers.reverse()) await close()
  rmSync(folder, { recursive: true, force: true })
})

async function sql<Row extends Record<string, unknown>>(statement: string, values: readonly unknown[] = []) {
  const client = new Client({ connectionString: admin })
  await client.connect()
  try {
    return (await client.query<Row>(statement, [...values])).rows
  } finally {
    await client.end()
  }
}

beforeEach(async () => {
  await sql("delete from session.sent")
})

const email = () => `person${String(Math.random()).slice(2, 10)}@example.com`
const askThroughFront = (extra?: Record<string, string>) =>
  ask(base, "POST", signInRoutes.email.path, { email: email() }, undefined, extra)

it("makes a front secret for each start and keeps an operator's own", () => {
  expect(secret).toHaveLength(64)
  expect(selfHostEnvironment({ FILES_FOLDER: path.join(folder, "files") }).FORWARD_SECRET).not.toBe(secret)
  const own = "f".repeat(40)
  expect(selfHostEnvironment({ FILES_FOLDER: path.join(folder, "files"), FORWARD_SECRET: own }).FORWARD_SECRET).toBe(
    own,
  )
})

it("counts sign-in mail per visitor on a self-host, with the address that connected, never one a visitor wrote", async () => {
  expect((await askThroughFront({ [visitorAddressHeader]: "198.51.100.5" })).status).toBe(202)
  expect((await askThroughFront({ [forwardSecretHeader]: secret, [visitorAddressHeader]: "203.0.113.6" })).status).toBe(
    202,
  )
  const sources = await sql<{ source: string | null }>("select source from session.sent order by id")
  expect(sources.map((row) => row.source)).toEqual(["127.0.0.1", "203.0.113.6"])
})

it("stops one visitor of a self-host at 200 sign-in mails an hour, so the server-wide cap stays for everyone else", async () => {
  await sql(
    `insert into session.sent (email, code, token, issued, mailbox, source)
     select 'sender' || n || '@example.com', 'c', 's' || n, now(), 'sender' || n || '@example.com', '127.0.0.1'
     from generate_series(1, 200) n`,
  )
  const capped = await askThroughFront()
  expect(capped.status).toBe(429)
  expect(capped.json).toEqual({ ok: false, refusal: "busy", minutes: 60 })
  expect((await askThroughFront({ [forwardSecretHeader]: secret, [visitorAddressHeader]: "203.0.113.7" })).status).toBe(
    202,
  )
})
