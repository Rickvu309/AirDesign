import { randomBytes } from "node:crypto"
import { accountRoutes, doomRoutes, presentRoutes, shareRoutes, templateRoutes } from "@airdesign/catalog"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { connected } from "./testing/filled-account.js"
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

type Caller = "aira" | "grant"

async function headersOf(who: Person, caller: Caller): Promise<Record<string, string>> {
  if (caller === "aira") return { cookie: who.cookie }
  const { access } = await connected({ base: stack.base, mails: [], store: stack.store }, who.cookie)
  return { authorization: `Bearer ${access}` }
}

async function agentOf(who: Person, caller: Caller = "aira") {
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: await headersOf(who, caller) },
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

const personOnly = { ok: false, refusal: "person", note: expect.stringContaining("Only the person") }

describe.each(["aira", "grant"] as const)("through %s, an agent never lets more people see a deck", (caller) => {
  it("refuses to invite anyone, open the link or turn on a present link, and nothing changes", async () => {
    const deck = await stack.deckOf(owner)
    const execute = await agentOf(owner, caller)
    for (const script of [
      `share({ deck: "${deck}", email: "${viewer.email}", role: "can-view" })`,
      `share({ email: "${viewer.email}", role: "can-edit" })`,
      `shareLink({ access: "everyone", role: "can-view" })`,
      `shareLink({ access: "everyone", role: "can-edit" })`,
      "presentLink({ on: true })",
    ])
      expect(await execute(script, deck)).toMatchObject(personOnly)
    expect((await stack.post(doomRoutes.open.path, { deck }, viewer)).ok).toBe(false)
    expect((await stack.post(doomRoutes.open.path, { deck }, stranger)).ok).toBe(false)
    expect(stack.mailsTo(viewer.email).filter((mail) => mail.text.includes(deck))).toHaveLength(0)
    const people = await stack.post(shareRoutes.people.path, { deck }, owner)
    expect(people.present).toBeNull()
    expect(people.people).toHaveLength(1)
  })

  it("still narrows who can see it: removes a person, closes the link, turns off the present link", async () => {
    const deck = await stack.deckOf(owner)
    const execute = await agentOf(owner, caller)
    await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-edit" }, owner)
    await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-view" }, owner)
    await stack.post(presentRoutes.link.path, { deck, on: true }, owner)
    expect(await roleOf(viewer, deck)).toBe("can-edit")
    expect(await roleOf(stranger, deck)).toBe("can-view")
    const seen = await execute("people({})", deck)
    expect(seen.result.people).toHaveLength(2)
    expect(await execute(`unshare({ email: "${viewer.email}" })`, deck)).toMatchObject({ ok: true })
    expect(await execute(`shareLink({ access: "restricted", role: "can-view" })`, deck)).toMatchObject({ ok: true })
    expect(await execute("presentLink({ on: false })", deck)).toMatchObject({
      ok: true,
      result: { token: null, url: null },
    })
    expect((await stack.post(doomRoutes.open.path, { deck }, viewer)).ok).toBe(false)
    expect((await stack.post(doomRoutes.open.path, { deck }, stranger)).ok).toBe(false)
    expect((await stack.post(shareRoutes.people.path, { deck }, owner)).present).toBeNull()
  })
})

describe("an agent asked to present a page", () => {
  it("is told a page has no Present, whether the page is open or named by id, and can still turn the link off", async () => {
    const page = `page${randomBytes(6).toString("hex")}`
    expect(await stack.post(doomRoutes.create.path, { deck: page, product: "page" }, owner)).toMatchObject({ ok: true })
    const deck = await stack.deckOf(owner)
    const execute = await agentOf(owner)
    for (const answer of [
      await execute("presentLink({ on: true })", page),
      await execute(`presentLink({ deck: "${page}", on: true })`, deck),
      await execute(`presentLink({ deck: "${page}", on: true })`),
    ])
      expect(answer).toMatchObject({ ok: false, note: expect.stringContaining("A share link shows its pages") })
    expect(await execute(`presentLink({ deck: "${deck}", on: true })`, page)).toMatchObject(personOnly)
    expect((await stack.post(shareRoutes.people.path, { deck: page }, owner)).present).toBeNull()
    expect(await execute("presentLink({ on: false })", page)).toMatchObject({ ok: true, result: { token: null } })
  })
})

describe("an agent on a deck it does not own", () => {
  it("is refused every sharing change, and changes nothing", async () => {
    const deck = await stack.deckOf(owner)
    await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-edit" }, owner)
    const execute = await agentOf(viewer)
    for (const script of [
      `unshare({ email: "${viewer.email}" })`,
      `shareLink({ access: "restricted", role: "can-view" })`,
      "presentLink({ on: false })",
    ])
      expect(await execute(script, deck)).toMatchObject({
        ok: false,
        refusal: "owner",
        note: expect.stringContaining("Only the owner"),
      })
    for (const script of [
      `share({ email: "${stranger.email}", role: "can-view" })`,
      `shareLink({ access: "everyone", role: "can-edit" })`,
      "presentLink({ on: true })",
    ])
      expect(await execute(script, deck)).toMatchObject(personOnly)
    expect((await stack.post(doomRoutes.open.path, { deck }, stranger)).ok).toBe(false)
    const seen = await execute("people({})", deck)
    expect(seen).toMatchObject({ ok: true })
    expect(JSON.stringify(seen.result)).not.toContain("@")
  })

  it("names the field an ask gets wrong", async () => {
    const deck = await stack.deckOf(owner)
    const execute = await agentOf(owner)
    expect(await execute(`share({ email: "not an email", role: "can-view" })`, deck)).toMatchObject({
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

  it("publishes for the people who can already see it, and leaves opening it up to the person", async () => {
    const execute = await agentOf(owner)
    const published = await execute(
      `publishTemplate({ template: "${template}", description: "For board packs", tags: ["Board"] })`,
    )
    expect(published).toMatchObject({
      ok: true,
      result: { template: { description: "For board packs", tags: ["Board"], visibility: "restricted" } },
    })
    const first = published.result.template.publishedRev as number
    for (const script of [
      `templateAccess({ template: "${template}", visibility: "everyone" })`,
      `templateAccess({ template: "${template}", visibility: "community" })`,
      `publishTemplate({ template: "${template}", visibility: "community" })`,
      `share({ template: "${template}", email: "${stack.emailOf("invitee")}" })`,
    ])
      expect(await execute(script)).toMatchObject(personOnly)
    expect(await readBy(stranger)).toMatchObject({ ok: false })
    expect(await listedIn(stranger)).not.toContain(template)
    await stack.post(templateRoutes.visibility.path, { template, visibility: "community" }, owner)
    expect(await listedIn(stranger)).toContain(template)
    expect(await stack.retitle(owner, deck, "Work in progress")).toMatchObject({ ok: true })
    expect(await readBy(stranger)).toMatchObject({ template: { publishedRev: first } })
    const again = await execute(`publishTemplate({ template: "${template}" })`)
    expect(again.result.template.publishedRev).toBeGreaterThan(first)
    expect(await execute(`templateAccess({ template: "${template}", visibility: "restricted" })`)).toMatchObject({
      ok: true,
    })
    expect(await listedIn(stranger)).not.toContain(template)
  })

  it("removes a person the owner invited, and refuses another account's changes", async () => {
    const execute = await agentOf(owner)
    const invitee = stack.emailOf("invitee")
    await stack.post(templateRoutes.share.path, { template, email: invitee }, owner)
    expect(stack.mailsTo(invitee)).toHaveLength(1)
    expect((await execute(`unshare({ template: "${template}", email: "${invitee}" })`)).result.people).toHaveLength(1)
    await stack.post(templateRoutes.visibility.path, { template, visibility: "community" }, owner)
    const other = await agentOf(stranger)
    for (const script of [
      `templateAccess({ template: "${template}", visibility: "restricted" })`,
      `publishTemplate({ template: "${template}" })`,
      `unshare({ template: "${template}", email: "${invitee}" })`,
    ])
      expect(await other(script)).toMatchObject({ ok: false, refusal: "owner" })
    expect(await other(`templateAccess({ template: "t0000000000000000", visibility: "restricted" })`)).toMatchObject({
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

describe("making a template past this week's Aira limit", () => {
  it("tells the person and their agent the limit Aira uses, and makes nothing", async () => {
    let asked = 0
    const spent = await sharingStack({
      aira: {
        on: true,
        key: "test-key-not-real",
        secret: undefined,
        limits: { allowance: 1, countries: false },
        transport: async () => {
          throw new Error("no model in tests")
        },
        json: async () => {
          asked += 1
          return { answer: undefined, usage: { input: 0, output: 0, write5m: 0, write1h: 0, read: 0 } }
        },
      },
    })
    try {
      const person = await spent.person("spent")
      const deck = await spent.deckOf(person)
      expect(await spent.post(templateRoutes.make.path, { deck, keepImages: false }, person)).toMatchObject({
        ok: false,
        refusal: "allowance",
        resets: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/),
      })
      const client = new Client({ name: "airdesign-test", version: "0.0.0" })
      await client.connect(
        new StreamableHTTPClientTransport(new URL(`${spent.base}/mcp`), {
          requestInit: { headers: { cookie: person.cookie } },
        }),
      )
      const made = (
        await client.callTool({ name: "airdesign_execute", arguments: { script: "makeTemplate({})", deck } })
      ).structuredContent
      await client.close()
      expect(made).toMatchObject({
        ok: false,
        refusal: "limit",
        note: expect.stringContaining("this week's Aira limit"),
      })
      expect(asked).toBe(0)
      expect(
        (await spent.admin.query("select count(*)::int as n from deck.template where owner = $1", [person.email]))
          .rows[0].n,
      ).toBe(0)
    } finally {
      await spent.close()
    }
  })
})

describe("an agent's eleventh template in an hour", () => {
  it("is told it made too many templates, not that a share is full", async () => {
    const maker = await stack.person("maker")
    const deck = await stack.deckOf(maker)
    const run = await agentOf(maker)
    for (let made = 0; made < 10; made += 1) expect(await run("makeTemplate({})", deck)).toMatchObject({ ok: true })
    const eleventh = await run("makeTemplate({})", deck)
    expect(eleventh).toMatchObject({ ok: false, refusal: "limit", note: expect.stringContaining("ten templates") })
    expect(JSON.stringify(eleventh)).not.toContain("most people")
  }, 120_000)
})
