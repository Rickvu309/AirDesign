import {
  accountRoutes,
  creatorRoutes,
  deckRoutes,
  doomRoutes,
  shareRoutes,
  templateMediaPath,
  templateRoutes,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { styleOf } from "@airdesign/taste"
import { createHash } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { drainOriginals } from "./doom/original.js"
import { type Answer, type Person, type SharingStack, image, imageSha, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let author: Person
let invited: Person
let stranger: Person

const imageNode = doom.nodeId("p:1")
const deletedNode = doom.nodeId("p:2")
const publicAnswers: Answer[] = []

beforeAll(async () => {
  stack = await sharingStack()
  author = await stack.person("author")
  invited = await stack.person("invited")
  stranger = await stack.person("stranger")
  await stack.post(accountRoutes.name.path, { name: "Ada Lovelace" }, author)
})

afterAll(async () => {
  await stack.close()
})

const call = async (route: { readonly path: string }, body: unknown, who: Person) => {
  const answer = await stack.post(route.path, body, who)
  if (who !== author) publicAnswers.push(answer)
  return answer
}

async function templateDeck(owner = author): Promise<string> {
  const deck = await stack.deckOf(owner)
  await stack.upload(owner, deck)
  const at = { id: startIds.slide, at: doom.orderKeyBetween(null, null) }
  const box = { x: 100, y: 100, w: 400, h: 300, rotation: 0, flipH: false, flipV: false }
  const shape = (node: doom.NodeId) => [
    { node, prop: "type", value: "shape" },
    { node, prop: "parent", value: at },
    { node, prop: "box", value: box },
    { node, prop: "fills", value: [{ kind: "image", asset: imageSha, fit: "fill" }] },
  ]
  expect(await stack.edit(owner, deck, [...shape(imageNode), ...shape(deletedNode)] as never)).toMatchObject({
    ok: true,
  })
  expect(await stack.edit(owner, deck, [{ node: deletedNode, prop: "parent", value: null }])).toMatchObject({
    ok: true,
  })
  expect(await stack.retitle(owner, deck, "Published title")).toMatchObject({ ok: true })
  return deck
}

async function published(visibility: "restricted" | "everyone" | "community" = "restricted") {
  const deck = await templateDeck()
  const template = await stack.seedTemplate(deck, author)
  const answer = await call(templateRoutes.publish, { template, description: "", tags: ["Review"] }, author)
  expect(answer).toMatchObject({ ok: true, template: { template, publishedRev: 4, slideCount: 1, mine: true } })
  if (visibility !== "restricted")
    expect(await call(templateRoutes.visibility, { template, visibility }, author)).toMatchObject({ ok: true })
  return { deck, template }
}

const use = (template: string, who: Person) => call(templateRoutes.use, { template }, who)
const listed = async (scope: string, who: Person) =>
  ((await call(templateRoutes.list, { scope }, who)).templates as { template: string }[]).map((each) => each.template)

describe("who reads and uses a template", () => {
  it("keeps a restricted template to its owner and the people invited", async () => {
    const { template } = await published()
    expect(await call(templateRoutes.get, { template }, stranger)).toEqual({ ok: false, refusal: "missing" })
    expect(await use(template, stranger)).toEqual({ ok: false, refusal: "missing" })
    expect(await call(templateRoutes.preview, { template }, stranger)).toEqual({ ok: false, refusal: "missing" })
    expect(await call(templateRoutes.published, { template }, stranger)).toEqual({ ok: false, refusal: "missing" })
    expect(await listed("community", stranger)).not.toContain(template)
    const people = await call(templateRoutes.share, { template, email: invited.email }, author)
    expect(people.people.map((each: { role: string }) => each.role)).toEqual(["owner", "can-use"])
    expect(await call(templateRoutes.get, { template }, invited)).toMatchObject({
      ok: true,
      template: { template, mine: false, author: { name: "Ada Lovelace", handle: "ada-lovelace" } },
    })
    expect(await listed("shared", invited)).toContain(template)
    expect(await use(template, invited)).toMatchObject({ ok: true })
    await call(templateRoutes.unshare, { template, email: invited.email }, author)
    expect(await use(template, invited)).toEqual({ ok: false, refusal: "missing" })
  })

  it("opens an everyone template to any signed-in account with the link, without listing it", async () => {
    const { template } = await published("everyone")
    expect(await call(templateRoutes.get, { template }, stranger)).toMatchObject({ ok: true })
    expect(await use(template, stranger)).toMatchObject({ ok: true })
    expect(await listed("community", stranger)).not.toContain(template)
  })

  it("lists a community template for everyone and on its creator's profile", async () => {
    const { template } = await published("community")
    expect(await listed("community", stranger)).toContain(template)
    const profile = await call(creatorRoutes.profile, { handle: "ada-lovelace" }, stranger)
    expect(profile).toMatchObject({ ok: true, creator: { name: "Ada Lovelace", handle: "ada-lovelace", bio: null } })
    expect(profile.templates.map((each: { template: string }) => each.template)).toContain(template)
    expect(profile.creator.templates).toBe(profile.templates.length)
    expect(await call(creatorRoutes.profile, { handle: "nobody-here" }, stranger)).toEqual({
      ok: false,
      refusal: "missing",
    })
  })

  it("hides a template nobody has published yet from everyone but its owner", async () => {
    const deck = await templateDeck()
    const template = await stack.seedTemplate(deck, author)
    await call(templateRoutes.share, { template, email: invited.email }, author)
    await call(templateRoutes.visibility, { template, visibility: "community" }, author)
    expect(await call(templateRoutes.get, { template }, invited)).toEqual({ ok: false, refusal: "missing" })
    expect(await use(template, invited)).toEqual({ ok: false, refusal: "missing" })
    expect(await use(template, author)).toEqual({ ok: false, refusal: "missing" })
    expect(await listed("community", stranger)).not.toContain(template)
    expect(await listed("mine", author)).toContain(template)
  })

  it("emails an invited person once with the template's link", async () => {
    const { template } = await published()
    const invitee = stack.emailOf("invitee")
    expect(await call(templateRoutes.share, { template, email: invitee }, author)).toMatchObject({ ok: true })
    expect(await call(templateRoutes.share, { template, email: invitee }, author)).toMatchObject({ ok: true })
    const mails = stack.mailsTo(invitee)
    expect(mails).toHaveLength(1)
    expect(mails[0]?.subject).toContain("Ada Lovelace")
    expect(mails[0]?.text).toContain(`https://app.example/t/${template}`)
    expect(JSON.stringify(mails[0])).not.toContain(author.email)
  })

  it("publishes and lists in Community in one call, or does neither", async () => {
    const deck = await templateDeck()
    const template = await stack.seedTemplate(deck, author)
    const listedNow = async () => (await listed("community", stranger)).includes(template)
    await stack.admin.query("update deck.doom set trashed = now() where id = $1", [deck])
    expect(await call(templateRoutes.publish, { template, visibility: "community" }, author)).toMatchObject({
      ok: false,
    })
    expect(await listedNow()).toBe(false)
    expect((await stack.admin.query("select visibility from deck.template where id = $1", [template])).rows).toEqual([
      { visibility: "restricted" },
    ])
    await stack.admin.query("update deck.doom set trashed = null where id = $1", [deck])
    expect(await call(templateRoutes.publish, { template, visibility: "community" }, author)).toMatchObject({
      ok: true,
      template: { visibility: "community" },
    })
    expect(await listedNow()).toBe(true)
  })

  it("keeps publishing, visibility and invites with the owner", async () => {
    const { template } = await published("everyone")
    for (const [route, body] of [
      [templateRoutes.publish, { template }],
      [templateRoutes.visibility, { template, visibility: "community" }],
      [templateRoutes.share, { template, email: stranger.email }],
      [templateRoutes.people, { template }],
    ] as const)
      expect(await call(route, body, stranger)).toEqual({ ok: false, refusal: "owner" })
  })
})

describe("what a template hands out", () => {
  it("hands out the published snapshot after the owner keeps editing", async () => {
    const { deck, template } = await published("everyone")
    expect(await stack.retitle(author, deck, "Unpublished work")).toMatchObject({ ok: true, rev: 5 })
    const summary = await call(templateRoutes.get, { template }, author)
    expect(summary.template).toMatchObject({ rev: 5, publishedRev: 4 })
    const preview = await call(templateRoutes.preview, { template }, stranger)
    expect(JSON.stringify(preview)).toContain("Published title")
    expect(JSON.stringify(preview)).not.toContain("Unpublished work")
    const made = await use(template, stranger)
    const opened = await call(doomRoutes.open, { deck: made.deck }, stranger)
    expect(JSON.stringify(opened.fold)).toContain("Published title")
    expect(JSON.stringify(opened.fold)).not.toContain("Unpublished work")
    expect(await call(templateRoutes.get, { template }, stranger)).not.toHaveProperty("template.deck")
  })

  it("shows a reader every published slide and never the draft", async () => {
    const { deck, template } = await published("everyone")
    expect(await stack.retitle(author, deck, "Unpublished work")).toMatchObject({ ok: true })
    const shown = await call(templateRoutes.published, { template }, stranger)
    expect(shown).toMatchObject({ ok: true, template, rev: 1 })
    const fold = doom.readFold(shown.fold)
    expect(fold === undefined ? [] : doom.slidesOf(fold).map((slide) => slide.id)).toEqual([startIds.slide])
    expect(JSON.stringify(shown.fold)).toContain("Published title")
    expect(JSON.stringify(shown.fold)).not.toContain("Unpublished work")
  })

  it("names the published look's style so a reader's page never loads the styles", async () => {
    const { template } = await published("everyone")
    const shown = await call(templateRoutes.published, { template }, stranger)
    const fold = doom.readFold(shown.fold)
    const style = fold === undefined ? undefined : styleOf(doom.deckOf(fold).theme)?.style.name
    expect(style).toEqual(expect.any(String))
    expect(await call(templateRoutes.get, { template }, stranger)).toMatchObject({
      template: { themeSummary: { style } },
    })
  })

  it("hands each listed template's slide 1 with the list, so a card needs no second request", async () => {
    const { template } = await published("community")
    const preview = await call(templateRoutes.preview, { template }, stranger)
    const listed = await call(templateRoutes.list, { scope: "community" }, stranger)
    const card = listed.templates.find((each: { template: string }) => each.template === template)
    expect(card.preview).toEqual(preview.fold)
    const profile = await call(creatorRoutes.profile, { handle: "ada-lovelace" }, stranger)
    expect(profile.templates.find((each: { template: string }) => each.template === template).preview).toEqual(
      preview.fold,
    )
    expect(await call(templateRoutes.get, { template }, stranger)).not.toHaveProperty("template.preview")
  })

  it("previews slide 1 alone", async () => {
    const { template } = await published("everyone")
    const preview = await call(templateRoutes.preview, { template }, stranger)
    const fold = doom.readFold(preview.fold)
    expect(fold).toBeDefined()
    expect(doom.slidesOf(fold!).map((slide) => slide.id)).toEqual([startIds.slide])
  })

  it("starts a used template as a new deck at rev 1 with no history, tombstones or runs", async () => {
    const { template } = await published("everyone")
    const made = await use(template, stranger)
    const edits = await stack.admin.query("select rev, once from deck.doom_edit where deck = $1", [made.deck])
    expect(edits.rows).toEqual([{ rev: 1, once: "clone" }])
    const deck = await stack.admin.query("select owner, rev, runs from deck.doom where id = $1", [made.deck])
    expect(deck.rows).toEqual([{ owner: stranger.email, rev: 1, runs: {} }])
    const tombstones = await stack.admin.query(
      "select id from deck.doom_node where deck = $1 and node -> 'parent' = 'null'::jsonb",
      [made.deck],
    )
    expect(tombstones.rows).toEqual([])
    const nodes = await stack.admin.query<{ id: string }>("select id from deck.doom_node where deck = $1", [made.deck])
    expect(nodes.rows.map((row) => row.id)).not.toContain(deletedNode)
    expect(nodes.rows.map((row) => row.id)).toContain(imageNode)
    const stored = await stack.admin.query(
      "select published_fold::text as fold from deck.template where id = $1 and published_fold::text like $2",
      [template, `%${deletedNode}%`],
    )
    expect(stored.rows).toEqual([])
    const counted = await stack.admin.query("select use_count from deck.template where id = $1", [template])
    expect(counted.rows).toEqual([{ use_count: 1 }])
    expect(await call(doomRoutes.since, { deck: made.deck, rev: 0 }, stranger)).toMatchObject({ ok: true, rev: 1 })
    expect(await stack.retitle(stranger, made.deck, "Mine now")).toMatchObject({ ok: true, rev: 2 })
  })

  it("copies the images into the new deck so deleting the template's deck keeps them", async () => {
    const { deck, template } = await published("everyone")
    const made = await use(template, stranger)
    const account = createHash("sha256").update(stranger.email).digest("hex")
    const copied = await stack.admin.query("select key, sha256 from deck.media where deck = $1", [made.deck])
    expect(copied.rows).toEqual([{ key: `media/${account}/${made.deck}/${imageSha}`, sha256: imageSha }])
    await stack.post(deckRoutes.trash.path, { deck }, author)
    await stack.post(deckRoutes.delete.path, { decks: [deck] }, author)
    await stack.admin.query("update deck.original_delete set expires = now() - interval '1 second'")
    await drainOriginals(stack.admin, stack.store, { batch: 1000 })
    expect(await use(template, invited)).toEqual({ ok: false, refusal: "missing" })
    const read = await stack.post(deckRoutes.media.path, { deck: made.deck, sha256: imageSha }, stranger)
    expect(read).toMatchObject({ ok: true })
    expect(Buffer.from(stack.store.get(read.url))).toEqual(image)
  })

  it("shows a published template's pictures, an SVG as a drawing of it, to its readers and to no one else, cached for good", async () => {
    const picture = (template: string, who: Person) =>
      fetch(`${stack.base}${templateMediaPath(template, imageSha)}`, { headers: { cookie: who.cookie } })
    const listed = await published("community")
    const shown = await picture(listed.template, stranger)
    expect(shown.status).toBe(200)
    expect(shown.headers.get("content-type")).toBe("image/png")
    expect(shown.headers.get("cache-control")).toBe("private, max-age=31536000, immutable")
    expect(shown.headers.get("x-content-type-options")).toBe("nosniff")
    const kept = await published("restricted")
    expect((await picture(kept.template, stranger)).status).toBe(404)
    expect((await picture(kept.template, author)).status).toBe(200)
    const other = `${stack.base}${templateMediaPath(listed.template, "0".repeat(64))}`
    expect((await fetch(other, { headers: { cookie: stranger.cookie } })).status).toBe(404)
    expect((await fetch(`${stack.base}${templateMediaPath(listed.template, imageSha)}`)).status).toBe(401)
  })

  it("names a new deck after the name it is asked for", async () => {
    const { template } = await published("everyone")
    const namer = await stack.person("namer")
    const made = await call(templateRoutes.use, { template, name: "Board update" }, namer)
    const decks = await stack.post(deckRoutes.list.path, {}, namer)
    expect(decks.decks).toContainEqual(expect.objectContaining({ deck: made.deck, name: "Board update" }))
  })
})

it("removes a leaving account's templates and shares but keeps the decks others made from them", async () => {
  const leaving = await stack.person("leaving")
  await stack.post(accountRoutes.name.path, { name: "Leaving Creator" }, leaving)
  const deck = await templateDeck(leaving)
  const template = await stack.seedTemplate(deck, leaving)
  await stack.post(templateRoutes.publish.path, { template }, leaving)
  await stack.post(templateRoutes.visibility.path, { template, visibility: "everyone" }, leaving)
  await stack.post(templateRoutes.share.path, { template, email: invited.email }, leaving)
  await stack.post(shareRoutes.share.path, { deck, email: invited.email, role: "can-edit" }, leaving)
  const theirs = await stack.deckOf(author)
  await stack.post(shareRoutes.share.path, { deck: theirs, email: leaving.email, role: "can-view" }, author)
  const user = await stack.person("user")
  const made = await use(template, user)
  await stack.post(accountRoutes.delete.path, { email: leaving.email }, leaving)
  for (const [table, where] of [
    ["deck.template", "owner = $1"],
    ["deck.template_share", "template_id in (select id from deck.template where owner = $1)"],
    ["deck.deck_share", "email = $1"],
    ["deck.doom", "owner = $1"],
    ["session.account", "email = $1"],
  ] as const) {
    const left = await stack.admin.query(`select count(*)::int as rows from ${table} where ${where}`, [leaving.email])
    expect([table, left.rows]).toEqual([table, [{ rows: 0 }]])
  }
  const shared = await stack.admin.query("select count(*)::int as rows from deck.deck_share where deck_id = $1", [deck])
  expect(shared.rows).toEqual([{ rows: 0 }])
  expect(await call(doomRoutes.open, { deck: made.deck }, user)).toMatchObject({ ok: true })
  const read = await stack.post(deckRoutes.media.path, { deck: made.deck, sha256: imageSha }, user)
  expect(Buffer.from(stack.store.get(read.url))).toEqual(image)
  expect(await call(templateRoutes.get, { template }, invited)).toEqual({ ok: false, refusal: "missing" })
})

it("moves a placeholder handle to the person's name and keeps the template's author current", async () => {
  const renamed = await stack.person("renamed")
  const before = await stack.post(accountRoutes.profile.path, {}, renamed)
  expect(before.account.handle).toMatch(/^creator-[0-9a-f]{6}$/)
  const deck = await templateDeck(renamed)
  const template = await stack.seedTemplate(deck, renamed)
  await stack.post(templateRoutes.publish.path, { template }, renamed)
  const after = await stack.post(accountRoutes.name.path, { name: "Grace Hopper" }, renamed)
  expect(after.account).toMatchObject({ name: "Grace Hopper", handle: "grace-hopper" })
  expect((await stack.post(accountRoutes.name.path, { name: "Admiral" }, renamed)).account.handle).toBe("grace-hopper")
  const summary = await stack.post(templateRoutes.get.path, { template }, renamed)
  expect(summary.template.author).toEqual({ name: "Admiral", handle: "grace-hopper" })
})

it("never hands another account an author's email", () => {
  expect(publicAnswers.length).toBeGreaterThan(10)
  const seen = JSON.stringify(publicAnswers)
  expect(seen).not.toContain(author.email)
  expect(seen).not.toContain("@example.com")
})
