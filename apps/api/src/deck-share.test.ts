import { deckRoutes, doomRoutes, shareRoutes, stampFormat } from "@airdesign/catalog"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { type Person, type SharingStack, imageSha, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person
let viewer: Person
let editor: Person
let stranger: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
  viewer = await stack.person("viewer")
  editor = await stack.person("editor")
  stranger = await stack.person("stranger")
})

afterAll(async () => {
  await stack.close()
})

const open = (who: Person, deck: string) => stack.post(doomRoutes.open.path, { deck }, who)
const since = (who: Person, deck: string, rev = 0) => stack.post(doomRoutes.since.path, { deck, rev }, who)
const media = (who: Person, deck: string) => stack.post(deckRoutes.media.path, { deck, sha256: imageSha }, who)
const upload = (who: Person, deck: string) =>
  stack.post(deckRoutes.mediaUpload.path, { deck, bytes: 10, sha256: "b".repeat(64) }, who)
const screenshots = (who: Person, deck: string) =>
  stack.post(doomRoutes.screenshots.path, { deck, rev: 1, screenshots: { keys: [], images: [] } }, who)
const sharedWith = async (email: string, deck: string) =>
  (await stack.admin.query("select 1 from deck.deck_share where deck_id = $1 and email = $2", [deck, email])).rows
    .length === 1
const share = (deck: string, email: string, role: "can-view" | "can-edit", by = owner) =>
  stack.post(shareRoutes.share.path, { deck, email, role }, by)

async function sharedDeck(): Promise<string> {
  const deck = await stack.deckOf(owner)
  await stack.upload(owner, deck)
  expect((await share(deck, viewer.email, "can-view")).ok).toBe(true)
  expect((await share(deck, editor.email, "can-edit")).ok).toBe(true)
  return deck
}

describe("a deck shared by email", () => {
  it("opens, follows and shows images to a viewer but refuses the viewer's edits, uploads and screenshots", async () => {
    const deck = await sharedDeck()
    expect(await stack.paintImage(owner, deck, "p:1", imageSha)).toMatchObject({ ok: true, rev: 2 })
    expect(await open(viewer, deck)).toMatchObject({ ok: true, deck, rev: 2, role: "can-view" })
    expect(await since(viewer, deck)).toMatchObject({ ok: true, rev: 2 })
    expect(await media(viewer, deck)).toMatchObject({ ok: true, sha256: imageSha })
    expect(await screenshots(viewer, deck)).toEqual(stampFormat({ ok: false, refusal: "owner" }))
    expect(await stack.retitle(viewer, deck, "Viewer wrote this")).toEqual(stampFormat({ ok: false, refusal: "owner" }))
    expect(await upload(viewer, deck)).toEqual({ ok: false, refusal: "owner" })
    expect((await open(owner, deck)).rev).toBe(2)
  })

  it("lands an editor's edits for the owner to follow, and the editor's uploads", async () => {
    const deck = await sharedDeck()
    expect(await open(editor, deck)).toMatchObject({ ok: true, role: "can-edit" })
    expect(await stack.retitle(editor, deck, "Editor wrote this")).toMatchObject({ ok: true, rev: 2 })
    const caught = await since(owner, deck, 1)
    expect(caught.edits).toHaveLength(1)
    expect(JSON.stringify(caught.edits)).toContain("Editor wrote this")
    expect(await upload(editor, deck)).toMatchObject({ ok: true })
  })

  it("wakes a viewer's held follow when the editor writes", async () => {
    const deck = await sharedDeck()
    const held = stack.post(doomRoutes.since.path, { deck, rev: 1, wait: true }, viewer)
    await new Promise((resolve) => setTimeout(resolve, 100))
    await stack.retitle(editor, deck, "Live")
    const caught = await held
    expect(caught).toMatchObject({ ok: true, rev: 2 })
    expect(JSON.stringify(caught.edits)).toContain("Live")
  })

  it("refuses an account with no share on every read and write", async () => {
    const deck = await sharedDeck()
    for (const answer of [
      await open(stranger, deck),
      await since(stranger, deck),
      await media(stranger, deck),
      await screenshots(stranger, deck),
      await stack.retitle(stranger, deck, "Stranger"),
      await upload(stranger, deck),
      await stack.post(shareRoutes.people.path, { deck }, stranger),
    ])
      expect(answer).toMatchObject({ ok: false, refusal: "owner" })
  })

  it("takes access back when the owner removes a person or trashes the deck", async () => {
    const deck = await sharedDeck()
    const removed = await stack.post(shareRoutes.unshare.path, { deck, email: viewer.email }, owner)
    expect(removed.people.map((person: { email: string }) => person.email)).toEqual([owner.email, editor.email])
    expect(await open(viewer, deck)).toEqual(stampFormat({ ok: false, refusal: "owner" }))
    expect(await stack.post(deckRoutes.trash.path, { deck }, owner)).toMatchObject({ ok: true })
    expect(await open(editor, deck)).toEqual(stampFormat({ ok: false, refusal: "owner" }))
    expect((await stack.post(shareRoutes.shared.path, {}, editor)).decks).not.toContainEqual(
      expect.objectContaining({ deck }),
    )
  })

  it("lets an email with no account in, once it signs in, and lists the deck as shared with it", async () => {
    const deck = await stack.deckOf(owner)
    const email = stack.emailOf("later")
    expect((await share(deck, email.toUpperCase(), "can-edit")).people).toContainEqual({
      role: "can-edit",
      name: null,
      email,
      invitedAt: expect.any(String),
    })
    const later = await stack.signIn(email)
    expect(await open(later, deck)).toMatchObject({ ok: true, role: "can-edit" })
    expect((await stack.post(shareRoutes.shared.path, {}, later)).decks).toEqual([
      { deck, name: expect.any(String), product: "deck", edited: expect.any(String), role: "can-edit" },
    ])
    expect((await stack.post(deckRoutes.list.path, {}, later)).decks).toEqual([])
  })

  it("keeps sharing settings with the owner", async () => {
    const deck = await sharedDeck()
    for (const [path, body] of [
      [shareRoutes.share.path, { deck, email: stranger.email, role: "can-edit" }],
      [shareRoutes.unshare.path, { deck, email: viewer.email }],
      [shareRoutes.link.path, { deck, access: "everyone", role: "can-edit" }],
    ] as const)
      expect(await stack.post(path, body, editor)).toEqual({ ok: false, refusal: "owner" })
    expect(await stack.post(deckRoutes.trash.path, { deck }, editor)).toEqual({ ok: false, refusal: "owner" })
    expect(await share(deck, owner.email, "can-view")).toEqual({ ok: false, refusal: "field" })
  })

  it("emails a person once when a deck is first shared with them, with the deck's link", async () => {
    const deck = await stack.deckOf(owner)
    const invitee = stack.emailOf("invitee")
    expect((await share(deck, invitee, "can-view")).ok).toBe(true)
    expect((await share(deck, invitee, "can-edit")).ok).toBe(true)
    const mails = stack.mailsTo(invitee)
    expect(mails).toHaveLength(1)
    expect(mails[0]?.text).toContain(`https://app.example/s/${deck}`)
    expect(mails[0]?.html).toContain(`https://app.example/s/${deck}`)
    expect(JSON.stringify(mails[0])).not.toContain(owner.email)
  })

  it("emails a person about a deck at most once a day, and says when it held the email back", async () => {
    const deck = await stack.deckOf(owner)
    const invitee = stack.emailOf("again")
    expect(await share(deck, invitee, "can-view")).toMatchObject({ ok: true, invite: "sent" })
    await stack.post(shareRoutes.unshare.path, { deck, email: invitee }, owner)
    expect(await share(deck, invitee, "can-view")).toMatchObject({ ok: true, invite: "held" })
    expect(stack.mailsTo(invitee)).toHaveLength(1)
    expect(await share(deck, invitee, "can-edit")).not.toHaveProperty("invite")
  })

  it("holds invite emails back once an owner sent fifty in a day, and still shares", async () => {
    const busy = await stack.person("busy")
    const deck = await stack.deckOf(busy)
    await stack.admin.query(
      `insert into deck.invite_mail (owner, target, email, sent_at, sender)
      select $1, 'elsewhere', 'filler' || n || '@example.com', now(), $1 from generate_series(1, 50) n`,
      [busy.email],
    )
    const invitee = stack.emailOf("late")
    expect(await share(deck, invitee, "can-view", busy)).toMatchObject({ ok: true, invite: "held" })
    expect(stack.mailsTo(invitee)).toHaveLength(0)
    expect(await sharedWith(invitee, deck)).toBe(true)
  })

  it("answers a held follow at once when the person's role changes or their access ends", async () => {
    const deck = await sharedDeck()
    const rev = (await open(viewer, deck)).rev as number
    const held = stack.post(doomRoutes.since.path, { deck, rev, wait: true }, viewer)
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect((await share(deck, viewer.email, "can-edit")).ok).toBe(true)
    expect(await held).toMatchObject({ ok: true, role: "can-edit", edits: [] })
    const revoked = stack.post(doomRoutes.since.path, { deck, rev, wait: true }, viewer)
    await new Promise((resolve) => setTimeout(resolve, 300))
    await stack.post(shareRoutes.unshare.path, { deck, email: viewer.email }, owner)
    expect(await revoked).toEqual(stampFormat({ ok: false, refusal: "owner" }))
  })

  it("answers a held follow at once when the tab still holds an older role", async () => {
    const deck = await sharedDeck()
    const rev = (await open(viewer, deck)).rev as number
    const answer = await stack.post(doomRoutes.since.path, { deck, rev, wait: true, role: "can-edit" }, viewer)
    expect(answer).toMatchObject({ ok: true, role: "can-view", edits: [] })
  })

  it("never sends more than fifty invite emails a day, even when shares arrive at once", async () => {
    const busy = await stack.person("racer")
    const deck = await stack.deckOf(busy)
    await stack.admin.query(
      `insert into deck.invite_mail (owner, target, email, sent_at, sender)
      select $1, 'elsewhere', 'filler' || n || '@example.com', now(), $1 from generate_series(1, 40) n`,
      [busy.email],
    )
    const answers = await Promise.all(
      Array.from({ length: 30 }, (_, n) => share(deck, stack.emailOf(`burst${String(n)}`), "can-view", busy)),
    )
    expect(answers.filter((answer) => answer.invite === "sent")).toHaveLength(10)
    const logged = await stack.admin.query("select count(*)::int as n from deck.invite_mail where owner = $1", [
      busy.email,
    ])
    expect(logged.rows[0].n).toBe(50)
  })

  it("tells each caller its role on every catch-up, and follows a role change", async () => {
    const deck = await sharedDeck()
    expect(await since(viewer, deck)).toMatchObject({ ok: true, role: "can-view" })
    expect(await since(editor, deck)).toMatchObject({ ok: true, role: "can-edit" })
    expect(await since(owner, deck)).toMatchObject({ ok: true, role: "owner" })
    expect((await share(deck, viewer.email, "can-edit")).ok).toBe(true)
    expect(await since(viewer, deck)).toMatchObject({ ok: true, role: "can-edit" })
  })

  it("names people to everyone with access but shows their emails only to the owner", async () => {
    const deck = await sharedDeck()
    const seen = await stack.post(shareRoutes.people.path, { deck }, viewer)
    expect(seen).toMatchObject({ ok: true, role: "can-view", link: { access: "restricted", role: "can-view" } })
    expect(seen.people.map((person: { role: string }) => person.role)).toEqual(["owner", "can-view", "can-edit"])
    for (const email of [owner.email, viewer.email, editor.email]) expect(JSON.stringify(seen)).not.toContain(email)
    const managed = await stack.post(shareRoutes.people.path, { deck }, owner)
    expect(managed.people.map((person: { email: string }) => person.email)).toEqual([
      owner.email,
      viewer.email,
      editor.email,
    ])
  })
})

describe("a deck shared by link", () => {
  it("opens to any signed-in account while everyone has the link, at the link's role", async () => {
    const deck = await stack.deckOf(owner)
    expect(await open(stranger, deck)).toEqual(stampFormat({ ok: false, refusal: "owner" }))
    const viewing = await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-view" }, owner)
    expect(viewing.link).toEqual({ access: "everyone", role: "can-view" })
    expect(await open(stranger, deck)).toMatchObject({ ok: true, role: "can-view" })
    expect(await stack.retitle(stranger, deck, "Linked")).toEqual(stampFormat({ ok: false, refusal: "owner" }))
    await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-edit" }, owner)
    expect(await stack.retitle(stranger, deck, "Linked")).toMatchObject({ ok: true, rev: 2 })
    await stack.post(shareRoutes.link.path, { deck, access: "restricted", role: "can-edit" }, owner)
    expect(await open(stranger, deck)).toEqual(stampFormat({ ok: false, refusal: "owner" }))
    expect(await stack.retitle(stranger, deck, "Linked")).toEqual(stampFormat({ ok: false, refusal: "owner" }))
  })

  it("gives an email share its own role when the link gives less", async () => {
    const deck = await sharedDeck()
    await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-view" }, owner)
    expect(await open(editor, deck)).toMatchObject({ role: "can-edit" })
    expect(await stack.edit(editor, deck, [{ node: startIds.slide, prop: "name", value: "Kept" }])).toMatchObject({
      ok: true,
    })
  })
})

it("answers no session with 401 on every share route", async () => {
  for (const route of Object.values(shareRoutes)) {
    const reply = await stack.post(route.path, {}, { email: "", cookie: "" }).catch((error: Error) => error.message)
    expect(String(reply)).toContain("401")
  }
})
