import { accountRoutes, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { type Answer, type Person, type SharingStack, imageSha, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let author: Person
let invited: Person
let stranger: Person
const answersToOthers: Answer[] = []
const clients: Client[] = []

beforeAll(async () => {
  stack = await sharingStack()
  author = await stack.person("author")
  invited = await stack.person("invited")
  stranger = await stack.person("stranger")
  await stack.post(accountRoutes.name.path, { name: "Ada Lovelace" }, author)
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
  return async (script: string) => {
    const answer = (await client.callTool({ name: "airdesign_execute", arguments: { script } }))
      .structuredContent as Answer
    if (who !== author) answersToOthers.push(answer)
    return answer
  }
}

async function published(name: string, visibility: "restricted" | "everyone" | "community") {
  const deck = await stack.deckOf(author)
  await stack.upload(author, deck)
  const picture = doom.nodeId("p:1")
  const box = { x: 100, y: 100, w: 400, h: 300, rotation: 0, flipH: false, flipV: false }
  expect(
    await stack.edit(author, deck, [
      { node: picture, prop: "type", value: "shape" },
      { node: picture, prop: "parent", value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) } },
      { node: picture, prop: "box", value: box },
      { node: picture, prop: "fills", value: [{ kind: "image", asset: imageSha, fit: "fill" }] },
    ] as never),
  ).toMatchObject({ ok: true })
  expect(await stack.retitle(author, deck, name)).toMatchObject({ ok: true })
  const template = await stack.seedTemplate(deck, author, name)
  expect(
    await stack.post(templateRoutes.publish.path, { template, description: `${name} for agents` }, author),
  ).toMatchObject({ ok: true })
  if (visibility !== "restricted")
    expect(await stack.post(templateRoutes.visibility.path, { template, visibility }, author)).toMatchObject({
      ok: true,
    })
  return template
}

const listed = (answer: Answer) => (answer.result as { id: string }[]).map((each) => each.id)
const decksOf = async (who: Person) =>
  Number((await stack.admin.query("select count(*) from deck.doom where owner = $1", [who.email])).rows[0].count)

describe("templates for agents through mcp", () => {
  let restricted = ""
  let everyone = ""
  let community = ""

  beforeAll(async () => {
    restricted = await published("Mcp restricted plan", "restricted")
    everyone = await published("Mcp everyone plan", "everyone")
    community = await published("Mcp community plan", "community")
  })

  it("lists to another account only the Community template, in every scope", async () => {
    const execute = await agentOf(stranger)
    const shown = new Set<string>()
    for (const scope of ["all", "mine", "shared", "community"]) {
      const answer = await execute(`templates({ scope: "${scope}", query: "Mcp", limit: 20 })`)
      expect(answer.ok).toBe(true)
      for (const id of listed(answer)) shown.add(id)
    }
    expect([...shown]).toEqual([community])
  })

  it("lists the owner's own templates under mine, and a Restricted one under shared once invited", async () => {
    const own = await agentOf(author)
    expect(listed(await own('templates({ scope: "mine", query: "Mcp" })')).sort()).toEqual(
      [restricted, everyone, community].sort(),
    )
    const execute = await agentOf(invited)
    expect(listed(await execute('templates({ scope: "shared", query: "Mcp" })'))).toEqual([])
    await stack.post(templateRoutes.share.path, { template: restricted, email: invited.email }, author)
    expect(listed(await execute('templates({ scope: "shared", query: "Mcp" })'))).toEqual([restricted])
    expect(listed(await execute('templates({ scope: "community", query: "Mcp" })'))).toEqual([community])
    await stack.post(templateRoutes.unshare.path, { template: restricted, email: invited.email }, author)
  })

  it("finds by words with LIKE wildcards taken literally", async () => {
    const execute = await agentOf(stranger)
    expect(listed(await execute('templates({ query: "community plan" })'))).toEqual([community])
    expect(listed(await execute('templates({ query: "%" })'))).toEqual([])
  })

  it("reads an Everyone template by id and refuses a Restricted one of another account", async () => {
    const execute = await agentOf(stranger)
    const read = await execute(`template({ id: "${everyone}" })`)
    expect(read).toMatchObject({
      ok: true,
      result: { id: everyone, name: "Mcp everyone plan", outline: ["Mcp everyone plan"], mine: false },
    })
    expect(read.result).not.toHaveProperty("deck")
    const refused = await execute(`template({ id: "${restricted}" })`)
    expect(refused).toMatchObject({ ok: false, refusal: "field", field: "id" })
    expect(JSON.stringify(refused)).not.toContain("Mcp restricted plan")
  })

  it("refuses createDeck from a Restricted template of another account and creates no deck", async () => {
    const execute = await agentOf(stranger)
    const before = await decksOf(stranger)
    expect(await execute(`createDeck({ template: "${restricted}" })`)).toMatchObject({
      ok: false,
      refusal: "field",
      field: "template",
    })
    expect(await execute(`createDeck({ template: "${everyone}", style: "neutral" })`)).toMatchObject({
      ok: false,
      refusal: "field",
      field: "style",
    })
    expect(await decksOf(stranger)).toBe(before)
  })

  it("creates a personal deck from an Everyone template with its images and no history", async () => {
    const execute = await agentOf(stranger)
    const made = await execute(`createDeck({ template: "${everyone}", name: "Stranger plan" })`)
    expect(made).toMatchObject({ ok: true, template: everyone })
    const deck = made.deck as string
    const row = await stack.admin.query("select owner, name, rev from deck.doom where id = $1", [deck])
    expect(row.rows).toEqual([{ owner: stranger.email, name: "Stranger plan", rev: 1 }])
    const edits = await stack.admin.query("select rev from deck.doom_edit where deck = $1", [deck])
    expect(edits.rows).toEqual([{ rev: 1 }])
    const media = await stack.admin.query("select sha256 from deck.media where deck = $1", [deck])
    expect(media.rows).toEqual([{ sha256: imageSha }])
    expect(await execute(`template({ id: "${everyone}" }).uses`)).toMatchObject({ ok: true, result: 1 })
  })

  it("marks the owner's unpublished template and asks to publish it before a deck starts from it", async () => {
    const deck = await stack.deckOf(author)
    const draft = await stack.seedTemplate(deck, author, "Mcp draft plan")
    const own = await agentOf(author)
    const listed = (await own('templates({ scope: "mine", query: "Mcp draft" })')).result as Answer[]
    expect(listed).toMatchObject([{ id: draft, published: false }])
    const before = await decksOf(author)
    expect(await own(`createDeck({ template: "${draft}" })`)).toMatchObject({
      ok: false,
      field: "template",
      note: expect.stringContaining("not published yet"),
    })
    expect(await decksOf(author)).toBe(before)
  })

  it("says a template's images are missing, not that it is closed, and makes no deck", async () => {
    const faded = await published("Mcp faded plan", "everyone")
    const { rows } = await stack.admin.query<{ key: string }>(
      "select key from deck.template_media where template_id = $1",
      [faded],
    )
    for (const { key } of rows) stack.store.objects.delete(key)
    const execute = await agentOf(stranger)
    const before = await decksOf(stranger)
    expect(await execute(`createDeck({ template: "${faded}" })`)).toMatchObject({
      ok: false,
      field: "template",
      note: expect.stringContaining("images are missing"),
    })
    expect(await decksOf(stranger)).toBe(before)
  })

  it("never answers another account with the author's email", () => {
    expect(answersToOthers.length).toBeGreaterThan(0)
    expect(JSON.stringify(answersToOthers)).not.toContain(author.email)
  })
})
