import { createHash, randomBytes } from "node:crypto"

import { type DeckId, type StoredPicture, storedPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

import { deleteDecks, restoreDeck, trashDeck } from "./doom/deck-list.js"
import { createDoom, editDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { EditBy } from "./doom/edit-by.js"
import {
  type ViewSize,
  accountStoredSql,
  dropMedia,
  keepMedia,
  mediaKey,
  storedMedia,
  uploadMedia,
  viewKeys,
  viewSides,
} from "./doom/media.js"
import { drainOriginals } from "./doom/original.js"
import { publishTemplate, useTemplate } from "./doom/templates.js"
import { type SharingStack, sharingStack } from "./testing/sharing-stack.js"

type Person = { readonly email: string }

const drawingOf = (bytes: Uint8Array, side: number) => {
  const seed = createHash("sha256").update(bytes).digest().readUInt32BE(0)
  return new Uint8Array(side === viewSides.card ? 2_000 + (seed % 20_000) : 40_000 + (seed % 140_000))
}

vi.mock("./platform/svg-draw.js", async (real) => ({
  ...(await real<typeof import("./platform/svg-draw.js")>()),
  viewSvg: async (_lane: string, bytes: Uint8Array, side: number) => ({
    kind: "png",
    bytes: drawingOf(bytes, side),
    width: side,
    height: side,
  }),
}))

const limit = 300_000

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack({ accountLimits: { logoLookups: 120, decks: 1_000, stored: limit } })
})

afterAll(async () => {
  await stack.close()
})

const svgOf = (label: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="${String(label)}" height="9"/></svg>`,
  )

const shaOf = (bytes: Uint8Array) => storedPicture(createHash("sha256").update(bytes).digest("hex"))

const mainInsertSql = `
insert into deck.media (key, deck, sha256, bytes, account) select $3::text, $1::text, $4::text, $5::integer, $2::text
where (select ${accountStoredSql("$2::text")}) + $5::integer <= $6::float8
on conflict (deck, sha256) do nothing returning key`

const mainChargeSql = "update deck.media set view_bytes = view_bytes + $2 where key = $1"

type World = {
  readonly people: Person[]
  readonly decks: Map<string, { readonly owner: number; readonly pictures: Set<StoredPicture> }>
  readonly templates: { readonly id: string; readonly owner: number }[]
  readonly gone: Set<number>
}

const op = fc.oneof(
  {
    arbitrary: fc.record({
      kind: fc.constant("upload" as const),
      who: fc.nat(2),
      deck: fc.nat(5),
      label: fc.nat(400),
      how: fc.constantFrom("server", "tab", "main", "before"),
    }),
    weight: 8,
  },
  {
    arbitrary: fc.record({
      kind: fc.constant("read" as const),
      deck: fc.nat(5),
      at: fc.nat(30),
      size: fc.constantFrom<ViewSize>("full", "card"),
      how: fc.constantFrom("owner", "collaborator", "guest", "main"),
    }),
    weight: 8,
  },
  { arbitrary: fc.record({ kind: fc.constant("drop" as const), deck: fc.nat(5), at: fc.nat(30) }), weight: 2 },
  { arbitrary: fc.record({ kind: fc.constant("trash" as const), deck: fc.nat(5), back: fc.boolean() }), weight: 1 },
  { arbitrary: fc.record({ kind: fc.constant("delete" as const), deck: fc.nat(5) }), weight: 1 },
  { arbitrary: fc.record({ kind: fc.constant("template" as const), deck: fc.nat(5) }), weight: 1 },
  { arbitrary: fc.record({ kind: fc.constant("use" as const), who: fc.nat(2), at: fc.nat(10) }), weight: 2 },
  { arbitrary: fc.record({ kind: fc.constant("leave" as const), who: fc.nat(2) }), weight: 1 },
)

type Op = typeof op extends fc.Arbitrary<infer Value> ? Value : never

async function fresh(): Promise<World> {
  const people = [0, 1, 2].map((at) => ({ email: `bound${String(at)}${randomBytes(5).toString("hex")}@example.com` }))
  for (const person of people)
    await stack.admin.query("insert into session.account (email, created) values ($1, now())", [person.email])
  const world: World = { people, decks: new Map(), templates: [], gone: new Set() }
  for (const [owner, person] of people.entries())
    for (let made = 0; made < 2; made += 1) {
      const deck = `bound${randomBytes(6).toString("hex")}`
      expect(await createDoom(stack.deck, { deck: deck as DeckId }, person.email)).toMatchObject({ ok: true })
      world.decks.set(deck, { owner, pictures: new Set() })
      const other = people[(owner + 1) % people.length]!
      await stack.admin.query("insert into deck.deck_share (deck_id, email, role) values ($1, $2, 'can-edit')", [
        deck,
        other.email,
      ])
    }
  return world
}

let edits = 0

const deckAt = (world: World, at: number) => [...world.decks.keys()][at % Math.max(world.decks.size, 1)]

const pictureAt = (world: World, deck: string, at: number) => {
  const pictures = [...(world.decks.get(deck)?.pictures ?? [])]
  return pictures.length === 0 ? undefined : pictures[at % pictures.length]
}

async function placeIn(world: World, who: Person, deck: string, sha256: StoredPicture) {
  world.decks.get(deck)?.pictures.add(sha256)
  const writes: doom.Write[] = [
    { node: doom.nodeId(`c7:${String(world.decks.get(deck)?.pictures.size ?? 0)}`), prop: "type", value: "shape" },
    {
      node: doom.nodeId(`c7:${String(world.decks.get(deck)?.pictures.size ?? 0)}`),
      prop: "parent",
      value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) },
    },
    {
      node: doom.nodeId(`c7:${String(world.decks.get(deck)?.pictures.size ?? 0)}`),
      prop: "fills",
      value: [{ kind: "image", asset: sha256, fit: "fill" }],
    },
  ]
  const edit = { once: `b${String(++edits)}`, author: { kind: "person", id: "tab" }, writes }
  await editDoom(stack.deck, { deck: deck as DeckId, edit }, EditBy.byPerson(who.email))
}

async function upload(world: World, step: Extract<Op, { kind: "upload" }>, old: Set<string>) {
  const deck = deckAt(world, step.deck)
  if (deck === undefined || world.gone.has(step.who)) return
  const owner = world.decks.get(deck)!.owner
  const who = world.people[[owner, (owner + 1) % world.people.length][step.who % 2]!]!
  if (world.gone.has(world.people.indexOf(who))) return
  const bytes = svgOf(step.label)
  const sha256 = shaOf(bytes)
  const key = mediaKey(who.email, deck as DeckId, sha256)
  if (step.how === "server") {
    const kept = await keepMedia(stack.deck, deck as DeckId, bytes, who.email, stack.store, limit)
    if (kept.ok) await placeIn(world, who, deck, sha256)
    return
  }
  if (step.how === "tab") {
    const signed = (await uploadMedia(
      stack.deck,
      { deck: deck as DeckId, bytes: bytes.length, sha256 },
      who.email,
      stack.store,
      limit,
    )) as {
      ok: boolean
      url?: string
      headers?: Record<string, string>
    }
    if (!signed.ok) return
    try {
      stack.store.put(signed.url!, bytes, signed.headers!)
    } catch {
      return
    }
    await placeIn(world, who, deck, sha256)
    return
  }
  const inserted = await stack.admin.query(mainInsertSql, [deck, who.email, key, sha256, bytes.length, limit])
  if (inserted.rows.length === 0) return
  if (step.how === "before") {
    await stack.admin.query("update deck.media set fits = false where key = $1", [key])
    old.add(key)
  }
  await stack.store.write(key, bytes)
  await placeIn(world, who, deck, sha256)
}

async function read(world: World, step: Extract<Op, { kind: "read" }>, old: Set<string>) {
  const deck = deckAt(world, step.deck)
  if (deck === undefined) return
  const sha256 = pictureAt(world, deck, step.at)
  if (sha256 === undefined) return
  if (step.how !== "main") {
    const view = await storedMedia(stack.deck, deck as DeckId, sha256, stack.store, limit, step.size)
    expect(view).not.toBe("busy")
    return
  }
  const row = (
    await stack.admin.query<{ key: string }>("select key from deck.media where deck = $1 and sha256 = $2", [
      deck,
      sha256,
    ])
  ).rows[0]
  if (row === undefined) return
  const name = `${row.key}.${step.size}`
  if (stack.store.objects.has(name)) return
  const original = stack.store.objects.get(row.key)
  if (original === undefined) return
  const drawn = drawingOf(original, viewSides[step.size])
  await stack.store.write(name, drawn)
  await stack.admin.query(mainChargeSql, [row.key, drawn.byteLength])
  old.add(row.key)
}

async function drain() {
  await stack.admin.query("update deck.original_delete set expires = now() - interval '1 second'")
  await drainOriginals(stack.deck, stack.store, { batch: 10_000 })
}

async function step(world: World, each: Op, old: Set<string>) {
  if (each.kind === "upload") return upload(world, each, old)
  if (each.kind === "read") return read(world, each, old)
  if (each.kind === "leave") {
    if (world.gone.has(each.who)) return
    world.gone.add(each.who)
    await stack.admin.query("select session.delete_account($1)", [world.people[each.who]!.email])
    for (const [deck, held] of world.decks) if (held.owner === each.who) world.decks.delete(deck)
    return drain()
  }
  if (each.kind === "use") {
    const template = world.templates[each.at % Math.max(world.templates.length, 1)]
    const who = world.people[each.who]!
    if (template === undefined || world.gone.has(each.who)) return
    const deck = `bound${randomBytes(6).toString("hex")}`
    const used = await useTemplate(
      stack.deck,
      { template: template.id },
      who.email,
      stack.store,
      () => deck,
      (bytes) => roomFor(who.email, bytes),
    )
    if (used.ok) world.decks.set(deck, { owner: each.who, pictures: new Set() })
    return
  }
  const deck = deckAt(world, each.deck)
  if (deck === undefined) return
  const owner = world.decks.get(deck)!.owner
  const person = world.people[owner]!
  if (each.kind === "drop") {
    const sha256 = pictureAt(world, deck, each.at)
    if (sha256 === undefined) return
    world.decks.get(deck)?.pictures.delete(sha256)
    await dropMedia(stack.deck, deck as DeckId, [sha256], person.email)
    return drain()
  }
  if (each.kind === "trash") {
    if (each.back) await restoreDeck(stack.deck, { deck: deck as DeckId }, person.email)
    else await trashDeck(stack.deck, { deck: deck as DeckId }, person.email)
    return
  }
  if (each.kind === "delete") {
    await trashDeck(stack.deck, { deck: deck as DeckId }, person.email)
    await deleteDecks(stack.deck, { decks: [deck as DeckId] }, person.email)
    world.decks.delete(deck)
    world.templates.splice(0, world.templates.length, ...world.templates.filter((each) => each.id !== `t${deck}`))
    return drain()
  }
  const id = `t${deck}`
  if (world.templates.some((each) => each.id === id)) return
  await stack.admin.query(
    "insert into deck.template (id, deck, owner, author_name, author_handle, name) values ($1, $2, $3, '', 'bound', 'Bound') on conflict do nothing",
    [id, deck, person.email],
  )
  const published = await publishTemplate(
    stack.deck,
    { template: id, visibility: "everyone" },
    person.email,
    async () => new Map(),
    stack.store,
    (bytes) => roomFor(person.email, bytes, false),
  )
  if (published.ok) world.templates.push({ id, owner })
}

async function roomFor(email: string, bytes: number, decks = true): Promise<boolean> {
  const { rows } = await stack.admin.query<{ stored: string; decks: string }>(
    `select ${accountStoredSql("$1")} as stored, (select count(*) from deck.doom where owner = $1) as decks`,
    [email],
  )
  const stored = Number(rows[0]!.stored)
  return (!decks || Number(rows[0]!.decks) < 1_000) && (bytes === 0 ? stored < limit : stored + bytes <= limit)
}

async function holds(world: World, old: Set<string>) {
  for (const [at, person] of world.people.entries()) {
    if (world.gone.has(at)) continue
    const { rows } = await stack.admin.query<{ key: string; bytes: string; views: string; fits: boolean }>(
      `select key, bytes, view_bytes as views, fits from deck.media where account = $1
       union all select m.key, m.bytes, m.view_bytes, m.fits from deck.template_media m
       join deck.template t on t.id = m.template_id where t.owner = $1`,
      [person.email],
    )
    let counted = 0
    let kept = 0
    let over = 0
    for (const row of rows) {
      expect(Number(row.views)).toBeGreaterThanOrEqual(0)
      counted += Number(row.bytes) + Number(row.views)
      for (const each of [row.key, ...viewKeys(row.key)]) kept += stack.store.objects.get(each)?.byteLength ?? 0
      if (!row.fits || old.has(row.key)) over += Number(row.views)
    }
    expect(counted).toBe(kept)
    const total = Number(
      (await stack.admin.query<{ total: string }>(`select ${accountStoredSql("$1")} as total`, [person.email])).rows[0]!
        .total,
    )
    const edits = total - counted
    expect(total).toBeLessThanOrEqual(limit + over + edits)
  }
  const { rows } = await stack.admin.query<{ key: string }>(
    "select key from deck.media union select key from deck.template_media union select key from deck.original_delete",
  )
  const held = new Set(rows.map((row) => row.key))
  for (const name of stack.store.objects.keys()) {
    const base = name.replace(/\.(full|card)$/, "")
    if (!base.startsWith("filled/")) expect(held.has(base), name).toBe(true)
  }
}

it("keeps every account's stored total within its limit plus the drawings of pictures that already existed, and counts exactly what is stored", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(op, { minLength: 50, maxLength: 200 }), async (ops) => {
      const world = await fresh()
      const old = new Set<string>()
      for (const [at, each] of ops.entries()) {
        await step(world, each, old)
        if (at % 10 === 9) await holds(world, old)
      }
      await holds(world, old)
    }),
    { numRuns: 8, endOnFailure: true },
  )
}, 600_000)
