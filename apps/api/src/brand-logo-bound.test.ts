import { randomBytes } from "node:crypto"
import { crc32, deflateSync } from "node:zlib"

import type { BrandQuery } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"

import { findLogos } from "./doom/brand-logo.js"
import type { PinnedNet, Resolved } from "./platform/pinned-net.js"
import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"

const run = randomBytes(4).toString("hex")
let db: ReturnType<typeof openPool>

beforeAll(async () => {
  db = openPool((await postgresInfo()).deck, "brand-logo-bound")
})

afterAll(async () => {
  await db.end()
})

function chunk(kind: string, data: Buffer): Buffer {
  const head = Buffer.alloc(4)
  head.writeUInt32BE(data.length)
  const named = Buffer.concat([Buffer.from(kind, "ascii"), data])
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(crc32(named))
  return Buffer.concat([head, named, sum])
}

function noisePng(side: number): Uint8Array {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(side, 0)
  header.writeUInt32BE(side, 4)
  header.set([8, 2, 0, 0, 0], 8)
  const rows = Buffer.concat(
    Array.from({ length: side }, () => Buffer.concat([Buffer.from([0]), randomBytes(side * 3)])),
  )
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

const answer = (bytes: Uint8Array) => ({
  status: 200,
  location: undefined,
  length: bytes.length,
  body: (async function* () {
    yield bytes
  })(),
  cancel: () => {},
})

function nets(icon: (host: string) => Uint8Array) {
  const resolve = async (): Promise<readonly Resolved[]> => [{ address: "93.184.216.34", family: 4 }]
  const page: PinnedNet = {
    resolve,
    get: async () => answer(new TextEncoder().encode('<link rel="apple-touch-icon" href="/touch.png">')),
  }
  const image: PinnedNet = { resolve, get: async (url) => answer(icon(url.hostname)) }
  return { page, image }
}

const domain = (name: string) => `${name}-${run}.example.com`
const query = (name: string): BrandQuery => ({ key: domain(name), domain: domain(name), word: `${name}${run}` })
const stored = async () =>
  (
    await db.query<{ rows: string; bytes: string }>(
      `select count(*) as rows, coalesce(sum(octet_length(f.bytes)), 0) as bytes from deck.logo_file f
       where exists (select 1 from deck.logo_find k cross join jsonb_array_elements(k.found -> 'found') e
         where e ->> 'id' = f.sha256 and k.key like $1)`,
      [`%-${run}.example.com`],
    )
  ).rows[0]

it("keeps no icon larger than a logo needs, and keeps a logo-sized one", async () => {
  const big = noisePng(600)
  expect(big.length).toBeGreaterThan(1_000_000)
  const huge = await findLogos(db, query("huge"), {
    ...nets(() => big),
    wait: 10_000,
  })
  expect(huge).toEqual({ ok: false, miss: "none" })
  const fine = await findLogos(db, query("fine"), {
    ...nets(() => noisePng(120)),
    wait: 10_000,
  })
  expect(fine).toMatchObject({ ok: true })
  const kept = await stored()
  expect(Number(kept?.rows)).toBe(1)
  expect(Number(kept?.bytes)).toBeLessThan(512 * 1024)
})

it("keeps only the lookups used most recently, and drops the icons no kept lookup names", async () => {
  const finder = { ...nets(() => noisePng(80)), wait: 10_000, kept: 3 }
  let now = Date.now()
  const find = (name: string) => {
    now += 1_000
    return findLogos(db, query(name), { ...finder, now: () => now })
  }
  for (const name of ["a", "b", "c"]) expect(await find(name)).toMatchObject({ ok: true })
  expect(await find("a")).toMatchObject({ ok: true })
  for (const name of ["d", "e"]) expect(await find(name)).toMatchObject({ ok: true })
  const keys = (await db.query<{ key: string }>("select key from deck.logo_find order by used desc")).rows.map(
    (row) => row.key,
  )
  expect(keys).toEqual([domain("e"), domain("d"), domain("a")])
  expect(Number((await stored())?.rows)).toBe(3)
})
