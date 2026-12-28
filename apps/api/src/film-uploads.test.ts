import { shareRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

import { filmRoom } from "./doom/film-media.js"
import { drainOriginals } from "./doom/original.js"
import { filmFiles, named, voice } from "./testing/film-files.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("uploader")
})

afterAll(async () => {
  await stack.close()
})

const { film, ask, keep, rows, send, arrived, bring } = filmFiles(
  () => stack,
  () => owner,
)

const waiting = async (who: Person, sha256: string) =>
  (
    await stack.admin.query(
      "select 1 from deck.original_delete where owner = $1 and arriving and right(key, 64) = $2",
      [who.email, sha256],
    )
  ).rows.length

function gate() {
  let open = () => undefined as void
  const opened = new Promise<void>((resolve) => {
    open = resolve
  })
  return { open, opened }
}

async function friend(name: string, deck: string) {
  const other = await stack.person(name)
  await stack.post(shareRoutes.share.path, { deck, email: other.email, role: "can-edit" }, owner)
  return other
}

function duringCheck(act: () => Promise<unknown>) {
  const part = stack.store.part.bind(stack.store)
  let acted = false
  const spied = vi.spyOn(stack.store, "part").mockImplementation(async (...asked) => {
    const read = await part(...asked)
    if (!acted) {
      acted = true
      await act()
    }
    return read
  })
  return () => spied.mockRestore()
}

it("frees the place of an upload whose file somebody else kept first", async () => {
  const deck = await film()
  const other = await friend("slower", deck)
  const { bytes, sha256 } = await arrived(deck, other)
  await send(deck, bytes)
  expect(await waiting(other, sha256)).toBe(1)
  expect(await keep(deck, sha256, other)).toMatchObject({ ok: true })
  expect(await waiting(other, sha256)).toBe(0)
  expect(await ask(deck, bytes.length, sha256, other)).toMatchObject({ ok: true, file: { kind: "sound" } })
})

it("says a file is saved when somebody else saved it while this upload ran out", async () => {
  const deck = await film()
  const other = await friend("expired", deck)
  const { bytes, key, sha256 } = await arrived(deck, other)
  const done = duringCheck(async () => {
    await stack.admin.query("delete from deck.original_delete where key = $1", [key])
    stack.store.objects.delete(key)
    await send(deck, bytes)
  })
  try {
    expect(await keep(deck, sha256, other)).toMatchObject({ ok: true, file: { kind: "sound" } })
  } finally {
    done()
  }
})

it("keeps a good upload that was sent while an earlier one was found wrong", async () => {
  const deck = await film()
  const good = voice()
  const wrong = Uint8Array.from(good).fill(7)
  const [first, second] = [await ask(deck, good.length, named(good)), await ask(deck, good.length, named(good))]
  expect(second.url).not.toBe(first.url)
  stack.store.put(first.url, wrong, first.headers)
  const done = duringCheck(async () => stack.store.put(second.url, good, second.headers))
  try {
    expect(await keep(deck, named(good))).toMatchObject({ ok: false, refusal: "type" })
  } finally {
    done()
  }
  expect(await keep(deck, named(good))).toMatchObject({ ok: true })
  const [row] = await rows(deck)
  expect(stack.store.objects.get(row.key)).toEqual(good)
  expect(await waiting(owner, named(good))).toBe(0)
})

it("never saves bytes sent after the check, when the upload ran out and was asked for again", async () => {
  const deck = await film()
  const { bytes, key, sha256 } = await arrived(deck)
  const other = Uint8Array.from(bytes).fill(7)
  const done = duringCheck(async () => {
    await stack.admin.query("update deck.original_delete set expires = now() - interval '1 second' where key = $1", [
      key,
    ])
    const again = await ask(deck, bytes.length, sha256)
    stack.store.put(again.url, other, again.headers)
  })
  try {
    expect((await keep(deck, sha256)).ok).toBe(false)
  } finally {
    done()
  }
  expect(await rows(deck)).toEqual([])
})

it("hands out only a few places for one file, and lets the first upload finish beside the others", async () => {
  const who = await stack.person("again")
  const deck = await film(who)
  const bytes = voice()
  const asked = await Promise.all(
    Array.from({ length: filmRoom.tries + 6 }, () => ask(deck, bytes.length, named(bytes), who)),
  )
  const places = asked.filter((answer) => answer.ok === true)
  expect(places).toHaveLength(filmRoom.tries)
  expect(asked.filter((answer) => answer.refusal === "waiting")).toHaveLength(6)
  const [first] = places
  stack.store.put(first!.url, bytes, first!.headers)
  expect(await keep(deck, named(bytes), who)).toMatchObject({ ok: true })
})

async function later(bytes: Uint8Array, minutes: number) {
  await stack.admin.query(
    "update deck.original_delete set expires = expires - $1 * interval '1 minute' where right(key, 64) = $2",
    [minutes, named(bytes)],
  )
  await drainOriginals(stack.deck, stack.store, { batch: 1_000 })
}

it("sweeps an upload that ends long after another tab kept the file", async () => {
  const deck = await film()
  const bytes = voice()
  const slow = await ask(deck, bytes.length, named(bytes))
  await send(deck, bytes)
  await later(bytes, 16)
  stack.store.put(slow.url, bytes, slow.headers)
  await later(bytes, 80)
  const [row] = await rows(deck)
  expect([...stack.store.objects.keys()].filter((key) => key.endsWith(named(bytes)))).toEqual([row.key])
})

it("sweeps bytes that are sent again long after a check failed", async () => {
  const deck = await film()
  const bytes = voice()
  const signed = await ask(deck, bytes.length, named(bytes))
  stack.store.put(signed.url, Uint8Array.from(bytes).fill(7), signed.headers)
  expect(await keep(deck, named(bytes))).toMatchObject({ ok: false, refusal: "type" })
  await later(bytes, 16)
  stack.store.put(signed.url, bytes, signed.headers)
  await later(bytes, 80)
  expect([...stack.store.objects.keys()].filter((key) => key.endsWith(named(bytes)))).toEqual([])
})

it("brings a file beside an upload of the same file that is found wrong", async () => {
  const [from, deck] = [await film(), await film()]
  const good = voice()
  await send(from, good)
  const wrong = Uint8Array.from(good).fill(7)
  const signed = await ask(deck, good.length, named(good))
  stack.store.put(signed.url, wrong, signed.headers)
  const [reads, copied] = [gate(), gate()]
  const done = duringCheck(async () => {
    reads.open()
    await copied.opened
  })
  const copy = stack.store.copy.bind(stack.store)
  const spied = vi.spyOn(stack.store, "copy").mockImplementation(async (...asked) => {
    const failing = keep(deck, named(good))
    await reads.opened
    const landed = await copy(...asked)
    copied.open()
    expect(await failing).toMatchObject({ ok: false, refusal: "type" })
    return landed
  })
  try {
    expect(await bring(deck, from, [named(good)])).toEqual({ ok: true, files: [named(good)] })
  } finally {
    spied.mockRestore()
    done()
  }
  expect(await rows(deck)).toHaveLength(1)
  expect(await waiting(owner, named(good))).toBe(0)
})
