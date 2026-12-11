import {
  accountRoutes,
  deckRoutes,
  doomRoutes,
  shareRoutes,
  templateMediaPath,
  templateRoutes,
} from "@airdesign/catalog"
import { createHash } from "node:crypto"
import { deflateSync } from "node:zlib"
import { afterAll, beforeAll, expect, it } from "vitest"

import { drainOriginals } from "./doom/original.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let author: Person
let reader: Person
let minted: string | undefined
let counter = 0

beforeAll(async () => {
  stack = await sharingStack({ mint: () => minted ?? `made-${String(++counter)}-${String(Date.now())}` })
  author = await stack.person("author")
  reader = await stack.person("reader")
})

afterAll(async () => {
  await stack.close()
})

async function published(owner = author, label = "kept") {
  const deck = await stack.deckOf(owner)
  const sha = await stack.upload(owner, deck, Buffer.from(`an image ${label} ${deck}`))
  expect((await stack.paintImage(owner, deck, "p:1", sha)).ok).toBe(true)
  const template = await stack.seedTemplate(deck, owner)
  expect((await stack.post(templateRoutes.publish.path, { template }, owner)).ok).toBe(true)
  await stack.post(templateRoutes.visibility.path, { template, visibility: "community" }, owner)
  return { deck, sha, template, key: `templates/${template}/${sha}` }
}

const listed = async () =>
  (
    (await stack.post(templateRoutes.list.path, { scope: "community" }, reader)).templates as { template: string }[]
  ).map((each) => each.template)
const decksOf = async (who: Person) => (await stack.post(deckRoutes.list.path, {}, who)).decks.length as number
const useCount = async (template: string) =>
  (await stack.admin.query("select use_count from deck.template where id = $1", [template])).rows[0]?.use_count
const queued = async (key: string) =>
  (await stack.admin.query("select key from deck.original_delete where key = $1", [key])).rows.length > 0

async function publishedPicture(picture: string) {
  const deck = await stack.deckOf(author)
  const sha = await stack.upload(author, deck, Buffer.from(picture))
  expect((await stack.paintImage(author, deck, "p:1", sha)).ok).toBe(true)
  const template = await stack.seedTemplate(deck, author)
  expect((await stack.post(templateRoutes.publish.path, { template }, author)).ok).toBe(true)
  await stack.post(templateRoutes.visibility.path, { template, visibility: "community" }, author)
  return fetch(`${stack.base}${templateMediaPath(template, sha)}`, { headers: { cookie: reader.cookie } })
}

const svgOpen = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">'

it("shows another account a community template's SVG only as a picture drawn from it on the server", async () => {
  const shown = await publishedPicture(
    `${svgOpen}<script>parent.alert(1)</script><rect width="100" height="100" onload="alert(2)" fill="url(https://outside.example/p.svg#a)"/><image href="https://outside.example/t.png" width="9" height="9"/></svg>`,
  )
  expect(shown.status).toBe(200)
  expect(new TextDecoder().decode(new Uint8Array(await shown.arrayBuffer())).slice(1, 4)).toBe("PNG")
  expect(
    Object.fromEntries(
      ["content-type", "x-content-type-options", "content-security-policy"].map((name) => [
        name,
        shown.headers.get(name),
      ]),
    ),
  ).toEqual({
    "content-type": "image/png",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
  })
}, 60_000)

it("shows another account nothing for a community template picture its child cannot draw in time", async () => {
  const levels = Array.from(
    { length: 9 },
    (_, at) => `<g id="a${String(at + 1)}">${`<use href="#a${String(at)}"/>`.repeat(10)}</g>`,
  )
  const shown = await publishedPicture(
    `${svgOpen}<defs><g id="a0"><rect width="1" height="1"/></g>${levels.join("")}</defs><use href="#a9"/></svg>`,
  )
  expect(shown.status).toBe(404)
}, 60_000)

it("keeps its images under the template's own keys when it publishes", async () => {
  const { template, sha, key } = await published()
  const rows = await stack.admin.query("select sha256, key from deck.template_media where template_id = $1", [template])
  expect(rows.rows).toEqual([{ sha256: sha, key }])
  expect(stack.store.objects.has(key)).toBe(true)
})

it("stays listed and usable while its deck is in the trash, and goes with its images when the deck is deleted for good", async () => {
  const { deck, template, sha, key } = await published()
  await stack.post(deckRoutes.trash.path, { deck }, author)
  expect(await listed()).toContain(template)
  const made = await stack.post(templateRoutes.use.path, { template }, reader)
  expect(made.ok).toBe(true)
  await stack.post(deckRoutes.delete.path, { decks: [deck] }, author)
  expect(await listed()).not.toContain(template)
  expect(await stack.post(templateRoutes.get.path, { template }, author)).toEqual({ ok: false, refusal: "missing" })
  expect(await stack.post(templateRoutes.use.path, { template }, reader)).toEqual({ ok: false, refusal: "missing" })
  expect(await queued(key)).toBe(true)
  expect(
    (await stack.admin.query("select 1 from deck.template_media where template_id = $1", [template])).rows,
  ).toEqual([])
  await stack.admin.query("update deck.original_delete set expires = now() - interval '1 second'")
  await drainOriginals(stack.admin, stack.store, { batch: 1000 })
  expect(stack.store.objects.has(key)).toBe(false)
  const read = await stack.post(deckRoutes.media.path, { deck: made.deck, sha256: sha }, reader)
  expect(Buffer.from(stack.store.get(read.url)).toString()).toContain("an image kept")
})

it("counts a published template's images in its author's stored total until its deck is deleted for good", async () => {
  const tight = await sharingStack({ accountLimits: { logoLookups: 120, decks: 10, stored: 100_000 } })
  try {
    const owner = await tight.person("counted")
    const deck = await tight.deckOf(owner)
    const sha = await tight.upload(owner, deck, Buffer.from(`counted ${"x".repeat(40_000)}`))
    expect((await tight.paintImage(owner, deck, "p:1", sha)).ok).toBe(true)
    const template = await tight.seedTemplate(deck, owner)
    const more = Buffer.from(`more ${"y".repeat(15_000)}`)
    const room = async () =>
      tight.post(
        deckRoutes.mediaUpload.path,
        {
          deck: await tight.deckOf(owner),
          bytes: more.length,
          sha256: createHash("sha256").update(more).digest("hex"),
        },
        owner,
      )
    expect((await tight.post(templateRoutes.publish.path, { template }, owner)).ok).toBe(true)
    expect(await room()).toMatchObject({ ok: false })
    await tight.post(deckRoutes.trash.path, { deck }, owner)
    await tight.post(deckRoutes.delete.path, { decks: [deck] }, owner)
    expect(await room()).toMatchObject({ ok: true })
  } finally {
    await tight.close()
  }
})

it("refuses the whole use when one of its images is gone, making no deck and counting no use", async () => {
  const { template, key } = await published()
  stack.store.objects.delete(key)
  const before = await decksOf(reader)
  expect(await stack.post(templateRoutes.use.path, { template }, reader)).toEqual({ ok: false, refusal: "missing" })
  expect(await decksOf(reader)).toBe(before)
  expect(await useCount(template)).toBe(0)
})

it("queues a copied image for removal when its deck row does not land, and keeps one a deck holds", async () => {
  const first = await published(author, "first")
  const second = await published(author, "second")
  minted = `clash-${String(Date.now())}`
  const account = createHash("sha256").update(reader.email).digest("hex")
  expect((await stack.post(templateRoutes.use.path, { template: first.template }, reader)).ok).toBe(true)
  expect(await stack.post(templateRoutes.use.path, { template: second.template }, reader)).toEqual({
    ok: false,
    refusal: "present",
  })
  const clash = minted
  minted = undefined
  expect(await queued(`media/${account}/${clash}/${second.sha}`)).toBe(true)
  expect(await queued(`media/${account}/${clash}/${first.sha}`)).toBe(false)
  expect(await useCount(second.template)).toBe(0)
})

it("publishes only a deck its owner owns", async () => {
  const other = await stack.person("other")
  const deck = await stack.deckOf(other)
  await stack.post(shareRoutes.share.path, { deck, email: author.email, role: "can-edit" }, other)
  const template = await stack.seedTemplate(deck, author)
  expect(await stack.post(templateRoutes.publish.path, { template }, author)).toEqual({ ok: false, refusal: "owner" })
  const rows = await stack.admin.query("select published_fold from deck.template where id = $1", [template])
  expect(rows.rows).toEqual([{ published_fold: null }])
})

it("queues a leaving account's template images for removal", async () => {
  const leaving = await stack.person("leaving")
  const { key } = await published(leaving, "leaving")
  await stack.post(accountRoutes.delete.path, { email: leaving.email }, leaving)
  expect(await queued(key)).toBe(true)
  expect((await stack.admin.query("select key from deck.template_media where key = $1", [key])).rows).toEqual([])
})

it("drops an image from the template when a republished snapshot no longer holds it, and queues it for removal", async () => {
  const { deck, template, sha, key } = await published(author, "removed")
  const media = async () =>
    (await stack.admin.query("select sha256 from deck.template_media where template_id = $1", [template])).rows
  expect(await media()).toEqual([{ sha256: sha }])
  expect((await stack.edit(author, deck, [{ node: "p:1", prop: "parent", value: null }] as never)).ok).toBe(true)
  expect((await stack.post(templateRoutes.publish.path, { template }, author)).ok).toBe(true)
  expect(await media()).toEqual([])
  expect(await queued(key)).toBe(true)
  const later = await stack.person("later")
  const made = await stack.post(templateRoutes.use.path, { template }, later)
  expect(made.ok).toBe(true)
  expect((await stack.post(deckRoutes.media.path, { deck: made.deck, sha256: sha }, later)).ok).toBe(false)
})

it("refuses a sixth use in one minute the way it refuses an agent, copying no image and counting no use", async () => {
  const { template } = await published()
  const eager = await stack.person("eager")
  for (let made = 0; made < 5; made += 1)
    expect((await stack.post(templateRoutes.use.path, { template }, eager)).ok).toBe(true)
  const objects = stack.store.objects.size
  const refused = await stack.post(templateRoutes.use.path, { template }, eager)
  expect(refused).toEqual({ ok: false, refusal: "rate", note: expect.stringMatching(/^Five decks in one minute\. /) })
  expect(await decksOf(eager)).toBe(5)
  expect(await useCount(template)).toBe(5)
  expect(stack.store.objects.size).toBe(objects)
})

function blankPng(width: number, height: number, seed: number): Buffer {
  const crc = (bytes: Buffer) => {
    let value = 0xffffffff
    for (const byte of bytes) {
      value ^= byte
      for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
    }
    return (value ^ 0xffffffff) >>> 0
  }
  const chunk = (kind: string, data: Buffer) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(kind, "ascii"), data])
    const check = Buffer.alloc(4)
    check.writeUInt32BE(crc(body))
    return Buffer.concat([length, body, check])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head[8] = 1
  const row = Buffer.alloc(Math.ceil(width / 8) + 1)
  row[1] = seed
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

it("refuses to publish a template whose first slide holds more picture than the gallery shows, and lets one full-size picture through", async () => {
  const deck = await stack.deckOf(author)
  const nodes = ["p:1", "p:2"]
  for (const [at, node] of nodes.entries()) {
    const sha = await stack.upload(author, deck, blankPng(6_000, 5_000, at + 1))
    expect((await stack.paintImage(author, deck, node, sha)).ok).toBe(true)
  }
  const template = await stack.seedTemplate(deck, author)
  const refused = await stack.post(templateRoutes.publish.path, { template }, author)
  expect(refused).toMatchObject({ ok: false, refusal: "pictures" })
  const lone = await stack.deckOf(author)
  const sha = await stack.upload(author, lone, blankPng(8_000, 5_000, 3))
  expect((await stack.paintImage(author, lone, "p:1", sha)).ok).toBe(true)
  const kept = await stack.seedTemplate(lone, author)
  expect((await stack.post(templateRoutes.publish.path, { template: kept }, author)).ok).toBe(true)
})

it("refuses to list in the community gallery a template published before its first slide was held to the gallery's picture total", async () => {
  const deck = await stack.deckOf(author)
  const first = await stack.upload(author, deck, blankPng(6_000, 5_000, 7))
  expect((await stack.paintImage(author, deck, "p:1", first)).ok).toBe(true)
  const template = await stack.seedTemplate(deck, author)
  expect((await stack.post(templateRoutes.publish.path, { template }, author)).ok).toBe(true)
  const second = await stack.upload(author, deck, blankPng(6_000, 5_000, 8))
  expect((await stack.paintImage(author, deck, "p:2", second)).ok).toBe(true)
  const opened = (await stack.post(doomRoutes.open.path, { deck }, author)) as { readonly fold: unknown }
  await stack.admin.query("update deck.template set preview_fold = $2::jsonb where id = $1", [
    template,
    JSON.stringify(opened.fold),
  ])
  await stack.admin.query(
    `insert into deck.template_media (template_id, sha256, key, bytes)
     select $1, sha256, key, bytes from deck.media where deck = $2 and sha256 = $3`,
    [template, deck, second],
  )
  const listed = await stack.post(templateRoutes.visibility.path, { template, visibility: "community" }, author)
  expect(listed).toMatchObject({ ok: false, refusal: "pictures" })
})
