import { createHash, randomBytes } from "node:crypto"
import { type DeckId, deckRoutes, shareRoutes, storedPicture } from "@airdesign/catalog"
import { filmFileLimits, limits } from "@airdesign/doom"
import { movieFile, mp3File, wavFile } from "@airdesign/doom/testing"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

import { agentHost } from "./doom/agent-host.js"
import { createDoom } from "./doom/doom-deck.js"
import { filmRoom, keepFilmFile } from "./doom/film-media.js"
import { drainOriginals } from "./doom/original.js"
import { type Answer, type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("filmer")
})

afterAll(async () => {
  await stack.close()
})

const named = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
let made = 0
const voice = () => {
  const bytes = wavFile({ seconds: 1 })
  bytes.set(Buffer.from(String((made += 1))), 60)
  return bytes
}

async function film(who = owner): Promise<string> {
  const deck = `film${randomBytes(6).toString("hex")}`
  expect(await createDoom(stack.deck, { deck: deck as DeckId }, who.email, { product: "motion" })).toMatchObject({
    ok: true,
  })
  return deck
}

const ask = (deck: string, bytes: number, sha256: string, who = owner) =>
  stack.post(deckRoutes.filmUpload.path, { deck, bytes, sha256 }, who)
const keep = (deck: string, sha256: string, who = owner) => stack.post(deckRoutes.filmKeep.path, { deck, sha256 }, who)
const rows = async (deck: string) =>
  (await stack.admin.query("select key, sha256, account, film from deck.media where deck = $1", [deck])).rows
const waits = async (key: string) =>
  (await stack.admin.query("select 1 from deck.original_delete where key = $1", [key])).rows.length > 0

async function send(deck: string, bytes: Uint8Array, sha256 = named(bytes), who = owner): Promise<Answer> {
  const signed = await ask(deck, bytes.length, sha256, who)
  if (signed.ok !== true) return signed
  stack.store.put(signed.url, bytes, signed.headers)
  return keep(deck, sha256, who)
}

const lastKey = () => [...stack.store.objects.keys()].at(-1) ?? ""

it("keeps a sound and a video once the server has read them, and hands the bytes back", async () => {
  const deck = await film()
  const sound = voice()
  const video = movieFile([{ role: "vide", codec: "avc1", seconds: 4 }])
  expect(await send(deck, sound)).toEqual({ ok: true, file: { kind: "sound", type: "audio/wav", seconds: 1 } })
  expect(await send(deck, video)).toMatchObject({ ok: true, file: { kind: "video", width: 640, height: 360 } })
  const read = await stack.post(deckRoutes.media.path, { deck, sha256: named(sound) }, owner)
  expect(read).toMatchObject({ ok: true, bytes: sound.length })
  expect(stack.store.get(read.url)).toEqual(sound)
  expect(await ask(deck, sound.length, named(sound))).toEqual({
    ok: true,
    file: { kind: "sound", type: "audio/wav", seconds: 1 },
  })
  expect(await keep(deck, named(sound))).toMatchObject({ ok: true })
  expect(await rows(deck)).toHaveLength(2)
})

it("gives two editors of one film a place each for the same file", async () => {
  const deck = await film()
  const other = await stack.person("filmfriend")
  await stack.post(shareRoutes.share.path, { deck, email: other.email, role: "can-edit" }, owner)
  const sound = voice()
  const wrong = Uint8Array.from(sound).fill(7)
  const [first, second] = [
    await ask(deck, sound.length, named(sound), other),
    await ask(deck, sound.length, named(sound)),
  ]
  stack.store.put(first.url, wrong, first.headers)
  stack.store.put(second.url, sound, second.headers)
  expect(await keep(deck, named(sound), other)).toMatchObject({ ok: false, refusal: "type" })
  expect(await keep(deck, named(sound))).toMatchObject({ ok: true })
  const read = await stack.post(deckRoutes.media.path, { deck, sha256: named(sound) }, owner)
  expect(stack.store.get(read.url)).toEqual(sound)
})

it("counts nothing until the file is kept, and removes one that nobody asked to keep", async () => {
  const deck = await film()
  const bytes = voice()
  const signed = await ask(deck, bytes.length, named(bytes))
  stack.store.put(signed.url, bytes, signed.headers)
  const key = lastKey()
  await drainOriginals(stack.deck, stack.store, { batch: 1_000 })
  expect(stack.store.objects.has(key)).toBe(true)
  expect(await rows(deck)).toEqual([])
  await stack.admin.query("update deck.original_delete set expires = now() - interval '1 second' where key = $1", [key])
  expect(await keep(deck, named(bytes))).toEqual({ ok: false, refusal: "missing" })
  await drainOriginals(stack.deck, stack.store, { batch: 1_000 })
  expect(stack.store.objects.has(key)).toBe(false)
  expect(await waits(key)).toBe(false)
})

it("keeps a kept file through every later sweep", async () => {
  const deck = await film()
  const bytes = voice()
  await send(deck, bytes)
  const [row] = await rows(deck)
  expect(await waits(row.key)).toBe(false)
  await drainOriginals(stack.deck, stack.store, { batch: 1_000 })
  expect(stack.store.objects.has(row.key)).toBe(true)
})

it("reads the bytes, not the promise: a wrong kind, a wrong name and a long video are refused and removed", async () => {
  const deck = await film()
  const picture = Buffer.from("\u0089PNG and then nothing a film can play")
  const long = movieFile([{ role: "vide", codec: "avc1", seconds: 75 }])
  const other = voice()
  for (const [bytes, sha256, refusal] of [
    [picture, named(picture), "type"],
    [long, named(long), "length"],
    [other, named(picture).replace(/^./, "0"), "type"],
  ] as const) {
    expect(await send(deck, bytes, sha256)).toEqual({ ok: false, refusal })
    expect([...stack.store.objects.keys()].filter((key) => key.endsWith(sha256))).toEqual([])
  }
  expect(await rows(deck)).toEqual([])
})

it("takes files only into a film, and only from a person who may edit it", async () => {
  const bytes = voice()
  const deck = await film()
  const [viewer, stranger] = [await stack.person("watcher"), await stack.person("stranger")]
  await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-view" }, owner)
  for (const who of [viewer, stranger]) {
    expect(await ask(deck, bytes.length, named(bytes), who)).toEqual({ ok: false, refusal: "owner" })
    expect(await keep(deck, named(bytes), who)).toEqual({ ok: false, refusal: "owner" })
  }
  expect(await ask(await stack.deckOf(owner), bytes.length, named(bytes))).toEqual({ ok: false, refusal: "deck" })
})

async function useSound(deck: string, bytes: Uint8Array) {
  const { rows: nodes } = await stack.admin.query("select id from deck.doom_node where deck = $1 and type = 'deck'", [
    deck,
  ])
  const track = { media: named(bytes), at: 0, gain: 1 }
  const landed = await stack.edit(owner, deck, [{ node: nodes[0].id, prop: "film.track.voice", value: track } as never])
  expect(landed).toMatchObject({ ok: true })
}

it("copies a film with its sound, and still knows the copy is a sound", async () => {
  const deck = await film()
  const bytes = voice()
  await send(deck, bytes)
  await useSound(deck, bytes)
  const host = agentHost({ deck: stack.deck, email: owner.email, originals: stack.store } as unknown as Parameters<
    typeof agentHost
  >[0])
  const copied = await host.createFromDeck!(deck as DeckId, undefined, "once")
  if (!copied.ok) throw new Error(JSON.stringify(copied))
  expect(await ask(copied.deck, bytes.length, named(bytes))).toEqual({
    ok: true,
    file: { kind: "sound", type: "audio/wav", seconds: 1 },
  })
})

it("lets a viewer read a sound only while the film uses it", async () => {
  const deck = await film()
  const viewer = await stack.person("listener")
  await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-view" }, owner)
  const [used, unused] = [voice(), voice()]
  await send(deck, used)
  await send(deck, unused)
  await useSound(deck, used)
  const reads = async (bytes: Uint8Array) =>
    (await stack.post(deckRoutes.media.path, { deck, sha256: named(bytes) }, viewer)).ok
  expect([await reads(used), await reads(unused)]).toEqual([true, false])
})

it("holds a film to its own room, apart from the room its pictures have", async () => {
  const deck = await film()
  const fill = (bytes: number, kind: string | null) =>
    stack.admin.query(
      "insert into deck.media (key, deck, sha256, bytes, account, film) values ($1, $2, $3, $4, null, $5)",
      [`filled/${randomBytes(8).toString("hex")}`, deck, randomBytes(32).toString("hex"), bytes, kind],
    )
  await fill(filmRoom.deck - 10_000, '{"kind":"video"}')
  const sound = voice()
  expect(await ask(deck, 10_001, named(sound))).toEqual({ ok: false, refusal: "limit" })
  expect(await send(deck, sound)).toMatchObject({ ok: true })
  expect(
    await stack.post(deckRoutes.mediaUpload.path, { deck, bytes: 5, sha256: "a".repeat(64) }, owner),
  ).toMatchObject({
    ok: true,
  })
  await fill(limits.bytes, null)
  expect(await ask(deck, 10, named(mp3File(9)))).toMatchObject({ ok: true })
  expect(await ask(deck, filmFileLimits.video + 1, "b".repeat(64))).toEqual({ ok: false, refusal: "size" })
})

it("lets one person have only so many files on the way at once", async () => {
  const who = await stack.person("hurried")
  const deck = await film(who)
  const asked = Array.from({ length: filmRoom.waiting + 5 }, () => randomBytes(32).toString("hex"))
  const answers = await Promise.all(asked.map((sha256) => ask(deck, 100, sha256, who)))
  expect(answers.filter((answer) => answer.ok === true)).toHaveLength(filmRoom.waiting)
  expect(answers.filter((answer) => answer.refusal === "waiting")).toHaveLength(5)
  const [again] = asked.filter((_, at) => answers[at]?.ok === true)
  expect(await ask(deck, 100, again!, who)).toMatchObject({ ok: true })
})

it("keeps one row when two tabs keep the same file at once", async () => {
  const deck = await film()
  const bytes = voice()
  const signed = await ask(deck, bytes.length, named(bytes))
  stack.store.put(signed.url, bytes, signed.headers)
  const kept = await Promise.all([keep(deck, named(bytes)), keep(deck, named(bytes))])
  expect(kept.map((answer) => answer.ok)).toEqual([true, true])
  expect(await rows(deck)).toHaveLength(1)
})

it("answers a tab with the file another tab kept while it was looking for it", async () => {
  const deck = (await film()) as DeckId
  const bytes = voice()
  const signed = await ask(deck, bytes.length, named(bytes))
  stack.store.put(signed.url, bytes, signed.headers)
  const late = {
    query: async (...asked: Parameters<typeof stack.deck.query>) => {
      if (String(asked[0]).includes("starts_with(key"))
        expect(await keep(deck, named(bytes))).toMatchObject({ ok: true })
      return stack.deck.query(...asked)
    },
    connect: () => stack.deck.connect(),
  }
  const sha256 = storedPicture(named(bytes))
  const answer = await keepFilmFile(
    late as unknown as typeof stack.deck,
    { deck, sha256 },
    owner.email,
    stack.store,
    Number.MAX_SAFE_INTEGER,
  )
  expect(answer).toMatchObject({ ok: true, file: { kind: "sound" } })
  expect(await rows(deck)).toHaveLength(1)
})

async function arrived(deck: string, who = owner) {
  const bytes = voice()
  const signed = await ask(deck, bytes.length, named(bytes), who)
  stack.store.put(signed.url, bytes, signed.headers)
  return { bytes, key: lastKey(), sha256: named(bytes) }
}

it("does not sweep a file that is asked for again while the sweep is on its way", async () => {
  const deck = await film()
  const { bytes, key, sha256 } = await arrived(deck)
  await stack.admin.query("update deck.original_delete set expires = now() - interval '1 second' where key = $1", [key])
  const late = {
    query: async (...asked: Parameters<typeof stack.deck.query>) => {
      const found = await stack.deck.query(...asked)
      if (String(asked[0]).startsWith("select key from deck.original_delete")) await ask(deck, bytes.length, sha256)
      return found
    },
    connect: () => stack.deck.connect(),
  }
  await drainOriginals(late as unknown as typeof stack.deck, stack.store, { batch: 1_000 })
  expect(stack.store.objects.has(key)).toBe(true)
  expect(await keep(deck, sha256)).toMatchObject({ ok: true })
})

it("takes a file again when its stored bytes are gone", async () => {
  const deck = await film()
  const bytes = voice()
  await send(deck, bytes)
  stack.store.objects.delete(lastKey())
  expect(await send(deck, bytes)).toMatchObject({ ok: true, file: { kind: "sound" } })
  expect(await rows(deck)).toHaveLength(1)
})

it("removes a deleted account's files at once, kept or on their way, and keeps none of them after that", async () => {
  const who = await stack.person("leaver")
  const deck = await film(who)
  await send(deck, voice(), undefined, who)
  const kept = lastKey()
  const { key } = await arrived(deck, who)
  await stack.admin.query("select session.delete_account($1)", [who.email])
  await drainOriginals(stack.deck, stack.store, { owner: who.email })
  expect([kept, key].filter((each) => stack.store.objects.has(each))).toEqual([])
})

it("keeps nothing for a film that is deleted while its file is being read", async () => {
  const who = await stack.person("eraser")
  const deck = await film(who)
  const { key, sha256 } = await arrived(deck, who)
  const eraser = await stack.deck.connect()
  await eraser.query("begin")
  await eraser.query("delete from deck.doom where id = $1", [deck])
  const answer = keep(deck, sha256, who)
  await expect
    .poll(async () => {
      const { rows: waiting } = await stack.admin.query(
        "select 1 from pg_stat_activity where wait_event_type = 'Lock' and query like '%insert into deck.media%'",
      )
      return waiting.length
    })
    .toBe(1)
  await eraser.query("commit")
  eraser.release()
  expect((await answer).ok).toBe(false)
  expect(await rows(deck)).toEqual([])
  expect(await waits(key)).toBe(true)
})

it("does not count the files of a deleted film as files on the way", async () => {
  const who = await stack.person("tidy")
  const deck = await film(who)
  await stack.admin.query(
    `insert into deck.original_delete (key, owner, expires)
     select 'films/tidy/' || each, $1, now() + interval '15 minutes' from generate_series(1, $2) each`,
    [who.email, filmRoom.waiting],
  )
  expect(await ask(deck, 100, "c".repeat(64), who)).toMatchObject({ ok: true })
})

it("keeps nothing when the sweep took the bytes and another tab asked for them again", async () => {
  const deck = await film()
  const { bytes, key, sha256 } = await arrived(deck)
  const part = stack.store.part.bind(stack.store)
  let reads = 0
  const swept = vi.spyOn(stack.store, "part").mockImplementation(async (...asked) => {
    const read = await part(...asked)
    if (asked[2] >= bytes.length && (reads += 1) === 2) {
      stack.store.objects.delete(key)
      await stack.admin.query("delete from deck.original_delete where key = $1", [key])
      await ask(deck, bytes.length, sha256)
    }
    return read
  })
  try {
    expect(await keep(deck, sha256)).toEqual({ ok: false, refusal: "missing" })
  } finally {
    swept.mockRestore()
  }
  expect(await rows(deck)).toEqual([])
  const again = await stack.admin.query("select arriving from deck.original_delete where right(key, 64) = $1", [sha256])
  expect(again.rows).toEqual([{ arriving: true }])
})

const bring = (deck: string, from: string, sha256s: readonly string[], who = owner) =>
  stack.post(deckRoutes.filmBring.path, { deck, from, sha256s }, who)

it("brings sounds and videos from one film into another, once, and leaves pictures to their own way", async () => {
  const [from, deck] = [await film(), await film()]
  const [sound, video] = [voice(), movieFile([{ role: "vide", codec: "avc1", seconds: made + 3 }])]
  await send(from, sound)
  await send(from, video)
  const wanted = [named(sound), named(video)]
  const picture = "d".repeat(64)
  await stack.admin.query("insert into deck.media (key, deck, sha256, bytes) values ($1, $2, $3, 9)", [
    `media/brought/${from}`,
    from,
    picture,
  ])
  for (let time = 0; time < 2; time += 1) {
    const answer = await bring(deck, from, [...wanted, picture, "e".repeat(64)])
    expect([...(answer.files as string[])].sort()).toEqual([...wanted].sort())
  }
  const brought = await rows(deck)
  expect(brought.map((row) => row.sha256).sort()).toEqual([...wanted].sort())
  for (const row of brought) {
    expect(stack.store.objects.has(row.key)).toBe(true)
    expect(await waits(row.key)).toBe(false)
    expect(row).toMatchObject({ account: owner.email, film: { seconds: expect.any(Number) } })
  }
})

it("brings only what the person may read, only into a film they may edit, and nothing past its room", async () => {
  const [from, deck] = [await film(), await film()]
  const [used, unused] = [voice(), voice()]
  await send(from, used)
  await send(from, unused)
  await useSound(from, used)
  const viewer = await stack.person("borrower")
  const theirs = await film(viewer)
  expect(await bring(theirs, from, [named(used)], viewer)).toEqual({ ok: false, refusal: "owner" })
  await stack.post(shareRoutes.share.path, { deck: from, email: viewer.email, role: "can-view" }, owner)
  expect(await bring(theirs, from, [named(used), named(unused)], viewer)).toEqual({ ok: true, files: [named(used)] })
  expect(await bring(deck, from, [named(used)], viewer)).toEqual({ ok: false, refusal: "owner" })
  await stack.admin.query(
    'insert into deck.media (key, deck, sha256, bytes, film) values ($1, $2, $3, $4, \'{"kind":"video"}\')',
    [`films/full/${deck}`, deck, "f".repeat(64), filmRoom.deck - 10],
  )
  expect(await bring(deck, from, [named(used)])).toEqual({ ok: false, refusal: "limit" })
  expect(await rows(deck)).toHaveLength(1)
})
