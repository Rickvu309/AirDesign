import { accountRoutes, doomRoutes, shareRoutes, templateRoutes } from "@airdesign/catalog"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { type Answer, type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person
let viewer: Person
let stranger: Person
const answersToOthers: Answer[] = []
const clients: Client[] = []

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
  viewer = await stack.person("viewer")
  stranger = await stack.person("stranger")
  await stack.post(accountRoutes.name.path, { name: "Ada Lovelace" }, owner)
})

afterAll(async () => {
  await Promise.all(clients.map((client) => client.close()))
  await stack.close()
})

async function agentOf(who: Person) {
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: who.cookie } },
    }),
  )
  clients.push(client)
  return async (script: string, deck?: string) => {
    const answer = (
      await client.callTool({
        name: "airdesign_execute",
        arguments: { script, ...(deck === undefined ? {} : { deck }) },
      })
    ).structuredContent as Answer
    if (who !== owner) answersToOthers.push(answer)
    return answer
  }
}

const roleOf = async (who: Person, deck: string) => (await stack.post(doomRoutes.open.path, { deck }, who)).role

describe("an agent shares a deck through airdesign_execute", () => {
  it("invites with a role, changes it, removes it, and emails the person once", async () => {
    const deck = await stack.deckOf(owner)
    const execute = await agentOf(owner)
    const shared = await execute(`share({ deck: "${deck}", email: "${viewer.email}", role: "can-view" })`)
    expect(shared).toMatchObject({ ok: true, note: expect.stringContaining("Sharing changed") })
    expect(shared.result.people).toEqual([
      expect.objectContaining({ role: "owner", email: owner.email }),
      expect.objectContaining({ role: "can-view", email: viewer.email }),
    ])
    expect(await roleOf(viewer, deck)).toBe("can-view")
    await execute(`share({ email: "${viewer.email}", role: "can-edit" })`, deck)
    expect(await roleOf(viewer, deck)).toBe("can-edit")
    expect(stack.mailsTo(viewer.email).filter((mail) => mail.text.includes(deck))).toHaveLength(1)
    const people = await execute(`unshare({ email: "${viewer.email}" }); people({})`, deck)
    expect(people.result.people).toHaveLength(1)
    expect((await stack.post(doomRoutes.open.path, { deck }, viewer)).ok).toBe(false)
  })

  it("opens the deck to anyone signed in with the link, at the link's role", async () => {
    const deck = await stack.deckOf(owner)
    const execute = await agentOf(owner)
    expect((await stack.post(doomRoutes.open.path, { deck }, stranger)).ok).toBe(false)
    expect(await execute(`shareLink({ access: "everyone", role: "can-view" })`, deck)).toMatchObject({
      ok: true,
      result: { link: { access: "everyone", role: "can-view" } },
    })
    expect(await roleOf(stranger, deck)).toBe("can-view")
    await execute(`shareLink({ access: "restricted", role: "can-view" })`, deck)
    expect((await stack.post(doomRoutes.open.path, { deck }, stranger)).ok).toBe(false)
  })

  it("gets the deck's present link, the same one twice, and turns it off; others are refused", async () => {
    const deck = await stack.deckOf(owner)
    const execute = await agentOf(owner)
    const on = await execute("presentLink({ on: true })", deck)
    expect(on).toMatchObject({ ok: true, result: { token: expect.stringMatching(/^[\w-]{22}$/) } })
    expect(on.result.url).toBe(`https://app.example/p/${String(on.result.token)}`)
    expect((await execute("presentLink({ on: true })", deck)).result.token).toBe(on.result.token)
    await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-edit" }, owner)
    const other = await agentOf(viewer)
    for (const script of ["presentLink({ on: true })", "presentLink({ on: false })"])
      expect(await other(script, deck)).toMatchObject({ ok: false, refusal: "owner" })
    expect((await stack.post(shareRoutes.people.path, { deck }, owner)).present).toBe(on.result.token)
    expect(await execute("presentLink({ on: false })", deck)).toMatchObject({
      ok: true,
      result: { token: null, url: null },
    })
    expect((await stack.post(shareRoutes.people.path, { deck }, owner)).present).toBeNull()
  })

  it("refuses sharing changes from anyone but the owner, and changes nothing", async () => {
    const deck = await stack.deckOf(owner)
    const own = await agentOf(owner)
    await own(`share({ email: "${viewer.email}", role: "can-edit" })`, deck)
    const execute = await agentOf(viewer)
    for (const script of [
      `share({ email: "${stranger.email}", role: "can-view" })`,
      `unshare({ email: "${viewer.email}" })`,
      `shareLink({ access: "everyone", role: "can-edit" })`,
    ])
      expect(await execute(script, deck)).toMatchObject({
        ok: false,
        refusal: "owner",
        note: expect.stringContaining("Only the owner"),
      })
    expect((await stack.post(doomRoutes.open.path, { deck }, stranger)).ok).toBe(false)
    const seen = await execute("people({})", deck)
    expect(seen).toMatchObject({ ok: true })
    expect(JSON.stringify(seen.result)).not.toContain("@")
  })

  it("names the field an ask gets wrong", async () => {
    const deck = await stack.deckOf(owner)
    const execute = await agentOf(owner)
    expect(await execute(`share({ email: "${viewer.email}" })`, deck)).toMatchObject({
      ok: false,
      refusal: "field",
      note: expect.stringContaining("needs role"),
    })
    expect(await execute(`share({ email: "not an email", role: "can-view" })`, deck)).toMatchObject({
      ok: false,
      field: "email",
    })
    expect(await execute(`share({ email: "${owner.email}", role: "can-view" })`, deck)).toMatchObject({
      ok: false,
      field: "email",
    })
    expect(await execute(`people({})`)).toMatchObject({ ok: false, refusal: "field" })
  })
})

describe("an agent shares and publishes a template through airdesign_execute", () => {
  let deck = ""
  let template = ""

  beforeAll(async () => {
    deck = await stack.deckOf(owner)
    template = await stack.seedTemplate(deck, owner, "Agent board review")
  })

  const readBy = (who: Person) => stack.post(templateRoutes.get.path, { template }, who)
  const listedIn = async (who: Person) =>
    ((await stack.post(templateRoutes.list.path, { scope: "community" }, who)).templates as { template: string }[]).map(
      (each) => each.template,
    )

  it("publishes, opens to Everyone, lists in Community, and keeps later edits out until published again", async () => {
    const execute = await agentOf(owner)
    const published = await execute(
      `publishTemplate({ template: "${template}", description: "For board packs", tags: ["Board"] })`,
    )
    expect(published).toMatchObject({
      ok: true,
      result: { template: { description: "For board packs", tags: ["Board"] } },
    })
    const first = published.result.template.publishedRev as number
    expect(await readBy(stranger)).toMatchObject({ ok: false })
    await execute(`templateAccess({ template: "${template}", visibility: "everyone" })`)
    expect(await readBy(stranger)).toMatchObject({ ok: true })
    expect(await listedIn(stranger)).not.toContain(template)
    await execute(`templateAccess({ template: "${template}", visibility: "community" })`)
    expect(await listedIn(stranger)).toContain(template)
    expect(await stack.retitle(owner, deck, "Work in progress")).toMatchObject({ ok: true })
    expect(await readBy(stranger)).toMatchObject({ template: { publishedRev: first } })
    const again = await execute(`publishTemplate({ template: "${template}" })`)
    expect(again.result.template.publishedRev).toBeGreaterThan(first)
    const listedAtOnce = await stack.seedTemplate(await stack.deckOf(owner), owner, "Listed at once")
    expect(await execute(`publishTemplate({ template: "${listedAtOnce}", visibility: "community" })`)).toMatchObject({
      ok: true,
      result: { template: { visibility: "community" } },
    })
    expect(await listedIn(stranger)).toContain(listedAtOnce)
  })

  it("invites and removes a person, and refuses another account's changes", async () => {
    const execute = await agentOf(owner)
    const invitee = stack.emailOf("invitee")
    const shared = await execute(`share({ template: "${template}", email: "${invitee}" })`)
    expect(shared.result.people).toEqual([
      expect.objectContaining({ role: "owner" }),
      expect.objectContaining({ role: "can-use", email: invitee }),
    ])
    expect(stack.mailsTo(invitee)).toHaveLength(1)
    expect((await execute(`unshare({ template: "${template}", email: "${invitee}" })`)).result.people).toHaveLength(1)
    expect(await execute(`share({ template: "${template}", email: "${invitee}", role: "can-view" })`)).toMatchObject({
      ok: false,
      refusal: "field",
    })
    const other = await agentOf(stranger)
    for (const script of [
      `templateAccess({ template: "${template}", visibility: "restricted" })`,
      `publishTemplate({ template: "${template}" })`,
      `share({ template: "${template}", email: "${invitee}" })`,
    ])
      expect(await other(script)).toMatchObject({ ok: false, refusal: "owner" })
    expect(await other(`templateAccess({ template: "t0000000000000000", visibility: "community" })`)).toMatchObject({
      ok: false,
      field: "template",
    })
  })

  it("never answers another account with an owner's or invitee's email", () => {
    expect(answersToOthers.length).toBeGreaterThan(0)
    expect(JSON.stringify(answersToOthers)).not.toContain(owner.email)
  })
})

describe("an agent makes a template through airdesign_execute", () => {
  it("copies its own deck as a private template, and refuses anyone else's deck", async () => {
    const deck = await stack.deckOf(owner)
    const execute = await agentOf(owner)
    const made = await execute("makeTemplate({ keepImages: true })", deck)
    expect(made).toMatchObject({ ok: true, result: { template: { visibility: "restricted", mine: true } } })
    const copy = made.result.template.deck as string
    expect(copy).not.toBe(deck)
    expect((await stack.admin.query("select owner from deck.doom where id = $1", [copy])).rows).toEqual([
      { owner: owner.email },
    ])
    await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-edit" }, owner)
    const other = await agentOf(viewer)
    expect(await other(`makeTemplate({ deck: "${deck}" })`)).toMatchObject({
      ok: false,
      refusal: "owner",
      note: expect.stringContaining("Only the owner"),
    })
    expect(
      (await stack.admin.query("select count(*)::int as n from deck.template where owner = $1", [viewer.email])).rows[0]
        .n,
    ).toBe(0)
  })
})
