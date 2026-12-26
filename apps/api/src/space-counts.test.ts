import { randomBytes } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"
import { crc32, deflateSync } from "node:zlib"
import { orderKeyBetween } from "@airdesign/doom"
import { afterAll, beforeAll, expect, it } from "vitest"

import { accountStoredSql } from "./doom/media.js"
import { reportSpace, spaceUsed } from "./doom/space-counts.js"
import { startIds } from "./doom/doom-start.js"
import { postgresInfo } from "./testing/harness.js"
import { image, sharingStack, type Person, type SharingStack } from "./testing/sharing-stack.js"
import type { Signal, Track } from "./signals/signals.js"
import { startApi } from "./start-api.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("space")
}, 120_000)

afterAll(async () => {
  await stack.close()
}, 60_000)

const chunk = (kind: string, data: Buffer) => {
  const named = Buffer.concat([Buffer.from(kind), data])
  const framed = Buffer.alloc(named.length + 8)
  framed.writeUInt32BE(data.length)
  named.copy(framed, 4)
  framed.writeUInt32BE(crc32(named), named.length + 4)
  return framed
}

const side = 128
const noise = () => {
  const header = Buffer.from([0, 0, 0, side, 0, 0, 0, side, 8, 6, 0, 0, 0])
  const lines = Array.from({ length: side }, () => Buffer.concat([Buffer.alloc(1), randomBytes(side * 4)]))
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(lines))),
    chunk("IEND", Buffer.alloc(0)),
  ])
  return `data:image/png;base64,${png.toString("base64")}`
}

const box = { x: 0, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false }
const drawn = (node: string, asset: string) =>
  [
    { node, prop: "type", value: "shape" },
    { node, prop: "parent", value: { id: startIds.slide, at: orderKeyBetween(null, null) } },
    { node, prop: "box", value: box },
    { node, prop: "fills", value: [{ kind: "image", asset, fit: "fill" }] },
  ] as never

it("counts edits undo can no longer reach apart from the ones it can", async () => {
  const deck = await stack.deckOf(owner)
  const before = await spaceUsed(stack.deck)
  expect(await stack.retitle(owner, deck, "Old")).toMatchObject({ ok: true })
  await stack.admin.query("update deck.doom_edit set landed = now() - interval '8 days' where deck = $1", [deck])
  expect(await stack.retitle(owner, deck, "New")).toMatchObject({ ok: true })

  const after = await spaceUsed(stack.deck)

  expect(after.history.rows - before.history.rows).toBe(2)
  expect(after.history.past.rows).toBeGreaterThan(before.history.past.rows)
  expect(after.history.rows - after.history.past.rows).toBeGreaterThan(0)
  expect(after.history.past.bytes).toBeGreaterThan(before.history.past.bytes)
  expect(after.history.past.bytes).toBeLessThan(after.history.bytes)
})

it("finds a picture kept as text in its layer and in its edit, and leaves a small layer out", async () => {
  const deck = await stack.deckOf(owner)
  const before = await spaceUsed(stack.deck)
  expect(await stack.edit(owner, deck, drawn("p:1", noise()))).toMatchObject({ ok: true })
  expect(await stack.retitle(owner, deck, "Only words")).toMatchObject({ ok: true })

  const { pictures } = await spaceUsed(stack.deck)

  expect(pictures.layers.rows - before.pictures.layers.rows).toBe(1)
  expect(pictures.history.rows - before.pictures.history.rows).toBe(1)
  expect(pictures.layers.bytes - before.pictures.layers.bytes).toBeGreaterThan(50_000)
  expect(pictures.history.bytes - before.pictures.history.bytes).toBeGreaterThan(50_000)
})

it("calls an uploaded file unused until a layer of its deck shows it", async () => {
  const deck = await stack.deckOf(owner)
  const before = (await spaceUsed(stack.deck)).originals
  const sha256 = await stack.upload(owner, deck)
  const uploaded = (await spaceUsed(stack.deck)).originals
  expect(uploaded.files - before.files).toBe(1)
  expect(uploaded.bytes - before.bytes).toBe(image.length)
  expect(uploaded.unused.files - before.unused.files).toBe(1)

  expect(await stack.paintImage(owner, deck, "p:2", sha256)).toMatchObject({ ok: true })

  expect((await spaceUsed(stack.deck)).originals).toEqual({ ...uploaded, unused: before.unused })
})

it("lists the accounts that hold most first, and every table with its size", async () => {
  const small = await stack.person("little")
  await stack.deckOf(small)
  const big = await stack.person("much")
  const deck = await stack.deckOf(big)
  await stack.upload(big, deck, Buffer.concat([image, Buffer.alloc(3_000_000, 32)]))

  const { people, tables, database } = await spaceUsed(stack.deck)

  expect(people[0]?.email).toBe(big.email)
  expect(people[0]?.bytes).toBeGreaterThanOrEqual(3_000_000)
  expect(people.map(({ bytes }) => bytes)).toEqual(people.map(({ bytes }) => bytes).toSorted((a, b) => b - a))
  expect(tables.map(({ name }) => name)).toEqual(expect.arrayContaining(["deck.doom_edit", "session.account"]))
  expect(tables.reduce((sum, { bytes }) => sum + bytes, 0)).toBeLessThan(database)
})

it("gives each account the size its own storage limit counts, with or without a deck", async () => {
  const deck = await stack.deckOf(owner)
  const guest = await stack.person("guest")
  await stack.admin.query("insert into deck.edit_bytes (deck, account, bytes) values ($1, $2, 1000000)", [
    deck,
    guest.email,
  ])
  await stack.admin.query("insert into deck.edit_bytes (deck, account, bytes) values ($1, null, 1000)", [deck])

  const { people } = await spaceUsed(stack.deck)

  expect(people.map(({ email }) => email)).toContain(guest.email)
  expect(people.map(({ email }) => email)).not.toContain(null)
  expect(new Set(people.map(({ bytes }) => bytes)).size).toBeGreaterThan(1)
  for (const { email, bytes } of people) {
    const { rows } = await stack.admin.query<{ bytes: number }>(`select ${accountStoredSql("$1")}::float8 as bytes`, [
      email,
    ])
    expect({ email, bytes }).toEqual({ email, bytes: rows[0]?.bytes })
  }
})

it("reports the totals once with no address and no deck", async () => {
  const deck = await stack.deckOf(owner)
  const sent: { email: string | undefined; signal: Signal }[] = []
  const track: Track = (email, signal) => void sent.push({ email, signal })

  await reportSpace((await postgresInfo()).deck, track)

  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ email: undefined, signal: { event: "space_used" } })
  expect(Object.values(sent[0]!.signal.properties).every((value) => typeof value === "number")).toBe(true)
  expect(JSON.stringify(sent)).not.toContain(owner.email)
  expect(JSON.stringify(sent)).not.toContain(deck)
})

it("counts a filled box or ellipse with an inner shadow, and no other layer", async () => {
  const deck = await stack.deckOf(owner)
  const counted = async () => {
    const sent: Signal[] = []
    await reportSpace((await postgresInfo()).deck, (_email, signal) => void sent.push(signal))
    const [signal] = sent
    if (signal?.event !== "space_used") throw new Error("No count was sent")
    return [signal.properties.hidden_inner_shadow_layers, signal.properties.hidden_inner_shadow_decks]
  }
  const before = await counted()
  const cast = { color: { var: "text" }, x: 0, y: 4, blur: 8, spread: 0 }
  const layer = (node: string, kind: string, geometry: object, filled: boolean) => [
    { node, prop: "type", value: "shape" },
    { node, prop: "parent", value: { id: startIds.slide, at: orderKeyBetween(null, null) } },
    { node, prop: "box", value: box },
    { node, prop: "geometry", value: geometry },
    { node, prop: "effects", value: [{ kind, ...cast }] },
    ...(filled ? [{ node, prop: "fills", value: [{ kind: "solid", color: { var: "accent1" } }] }] : []),
  ]
  const rect = { kind: "rect" }
  const layers = [
    layer("p:10", "innerShadow", rect, true),
    layer("p:11", "innerShadow", { kind: "ellipse" }, true),
    layer("p:12", "dropShadow", rect, true),
    layer("p:13", "innerShadow", rect, false),
    layer("p:14", "innerShadow", { kind: "preset", name: "triangle" }, true),
  ]
  expect(await stack.edit(owner, deck, layers.flat() as never)).toMatchObject({ ok: true })
  expect(await counted()).toEqual([before[0]! + 2, before[1]! + 1])
})

it("stops a count that waits too long and reports nothing", async () => {
  const sent: unknown[] = []
  await stack.admin.query("begin")
  try {
    await stack.admin.query("lock table deck.doom_edit in access exclusive mode")
    await expect(reportSpace((await postgresInfo()).deck, () => void sent.push(1), 200)).rejects.toThrow()
  } finally {
    await stack.admin.query("rollback")
  }
  expect(sent).toEqual([])
})

it("sends the totals once when the API starts listening", async () => {
  const info = await postgresInfo()
  const folder = mkdtempSync(path.join(tmpdir(), "space-files-"))
  let arrived = (_event: Record<string, unknown>) => {}
  const got = new Promise<Record<string, unknown>>((resolve) => {
    arrived = resolve
  })
  const posthog = createServer((request, response) => {
    let body = ""
    request.on("data", (part: Buffer) => (body += part.toString()))
    request.on("end", () => {
      response.end("{}")
      const event = JSON.parse(body) as Record<string, unknown>
      if (event.event === "space_used") arrived(event)
    })
  })
  await new Promise<void>((resolve) => posthog.listen(0, "127.0.0.1", resolve))
  const started = startApi(
    {
      SESSION_DATABASE_URL: info.session,
      DECK_DATABASE_URL: info.deck,
      LISTEN_DATABASE_URL: info.listen,
      FILES_FOLDER: folder,
      FONT_LIBRARY: "off",
      AIRA_ANTHROPIC_KEY: "test-key-not-real",
      AIRA_USER_SECRET: "test-user-secret-not-real-0123456789abcdef",
      POSTHOG_KEY: "test-posthog-key-not-real",
      POSTHOG_HOST: `http://127.0.0.1:${String((posthog.address() as AddressInfo).port)}`,
    },
    () => undefined,
  )
  if ("refusal" in started) throw new Error(started.refusal)
  try {
    await new Promise<void>((resolve) => started.server.listen(0, "127.0.0.1", resolve))
    expect(await got).toMatchObject({
      distinct_id: "airdesign-api",
      properties: { database: expect.any(Number), edits_past_undo: expect.any(Number) },
    })
  } finally {
    await started.stop()
    await new Promise((resolve) => posthog.close(resolve))
    rmSync(folder, { recursive: true, force: true })
  }
})
