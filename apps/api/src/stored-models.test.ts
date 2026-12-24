import { doomRoutes, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { embeddedPngArt, testTheme } from "@airdesign/doom/testing"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, it } from "vitest"

import { connected } from "./testing/filled-account.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let author: Person

beforeAll(async () => {
  stack = await sharingStack()
  author = await stack.person("models")
})

afterAll(async () => {
  await stack.close()
})

function ringObj(tube: number): string {
  const around = 48
  const across = 16
  const at = (i: number, j: number) => 1 + (i % around) * across + (j % across)
  const lines = ["o Sofa"]
  for (let i = 0; i < around; i++)
    for (let j = 0; j < across; j++) {
      const u = (2 * Math.PI * i) / around
      const v = (2 * Math.PI * j) / across
      const r = 20 + tube * Math.cos(v)
      lines.push(`v ${(r * Math.cos(u)).toFixed(4)} ${(r * Math.sin(u)).toFixed(4)} ${(tube * Math.sin(v)).toFixed(4)}`)
    }
  for (let i = 0; i < around; i++)
    for (let j = 0; j < across; j++) lines.push(`f ${at(i, j)} ${at(i + 1, j)} ${at(i + 1, j + 1)} ${at(i, j + 1)}`)
  return btoa(lines.join("\n"))
}

async function agentOf(who: Person) {
  const access = (await connected({ base: stack.base, mails: [], store: stack.store }, who.cookie)).access
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { authorization: `Bearer ${access}` } },
    }),
  )
  const run = async (script: string, deck?: string) =>
    (
      await client.callTool({
        name: "airdesign_execute",
        arguments: { script, ...(deck === undefined ? {} : { deck }) },
      })
    ).structuredContent as { ok: boolean; deck: string; result?: unknown; note?: string }
  return { run, close: () => client.close() }
}

const mediaOf = async (deck: string) =>
  (
    await stack.admin.query<{ sha256: string }>("select sha256 from deck.media where deck = $1 order by sha256", [deck])
  ).rows.map((row) => row.sha256)

async function pictureOf(deck: string, who: Person) {
  const opened = await stack.post(doomRoutes.open.path, { deck }, who)
  const fold = doom.readFold(opened.fold)!
  const model = [...fold.nodes.values()].find((node) => doom.propOf(node, "name") === "Model")
  const [paint] = doom.propOf(model, "fills") ?? []
  return {
    node: model?.id,
    base: opened.fold?.revs?.[model!.id]?.fills,
    asset: paint?.kind === "image" ? paint.asset : "",
  }
}

const placed = (tube: number) => `const model = importModel({ data: ${JSON.stringify(ringObj(tube))} })
insert({ kind: "block", block: "figure", parent: get().slides[0], studio: model.studio, parts: model.parts })`

it("keeps an agent's imported model as deck media, drops it when the script fails, and copies it with the deck", async () => {
  const agent = await agentOf(author)
  try {
    const made = await agent.run(`createDeck({ name: "Living room" }); ${placed(5)}`)
    expect(made.ok, JSON.stringify(made).slice(0, 400)).toBe(true)
    const shape = await agent.run(
      `get({ target: ${JSON.stringify(made.result)} }).origin.props.parts[0].shape`,
      made.deck,
    )
    const stored = (shape.result as { stored: string }).stored
    expect(shape.result).toEqual({ kind: "mesh", stored: expect.stringMatching(/^[0-9a-f]{64}$/) })
    const { asset } = await pictureOf(made.deck, author)
    const held = [stored, asset].toSorted()
    expect(await mediaOf(made.deck)).toEqual(held)

    const failed = await agent.run(`${placed(7)}\nthrow new Error("stop")`, made.deck)
    expect(failed.ok).toBe(false)
    expect(await mediaOf(made.deck)).toEqual(held)

    const template = await stack.seedTemplate(made.deck, author)
    expect((await stack.post(templateRoutes.publish.path, { template }, author)).ok).toBe(true)
    const used = await stack.post(templateRoutes.use.path, { template }, author)
    expect(used.ok, JSON.stringify(used)).toBe(true)
    expect(await mediaOf(String(used.deck))).toEqual(held)
    const turned = await agent.run(
      `update({ target: ${JSON.stringify(made.result)}, props: { camera: { azimuth: 80, elevation: 30 } } })`,
      String(used.deck),
    )
    expect(turned.ok, JSON.stringify(turned).slice(0, 400)).toBe(true)
  } finally {
    await agent.close()
  }
}, 120_000)

const small = `insert({ kind: "block", block: "figure", parent: get().slides[0], studio: { materials: [{ name: "Metal", color: "${testTheme.colors.accent1}" }] },
parts: [{ name: "Collar", material: "Metal", shape: { kind: "cylinder", radius: 6, bore: 2, height: 3, bevel: 0.35 } }] })`

it("keeps every picture an undo can bring back, and stores a figure in a few kilobytes of edit", async () => {
  const agent = await agentOf(author)
  try {
    const made = await agent.run(`createDeck({ name: "Collar" }); ${small}`)
    expect(made.ok, JSON.stringify(made).slice(0, 400)).toBe(true)
    const first = (await pictureOf(made.deck, author)).asset
    const target = JSON.stringify(made.result)
    await agent.run(`update({ target: ${target}, props: { camera: { azimuth: 80, elevation: 30 } } })`, made.deck)
    const second = (await pictureOf(made.deck, author)).asset
    expect(second).not.toBe(first)
    await agent.run(`remove({ target: ${target} })`, made.deck)
    await agent.run("get()", made.deck)
    expect(await mediaOf(made.deck)).toEqual([first, second].toSorted())
    const { rows } = await stack.admin.query<{ most: number }>(
      "select max(octet_length(edit::text) + coalesce(octet_length(replaced::text), 0))::int as most from deck.doom_edit where deck = $1",
      [made.deck],
    )
    expect(rows[0]!.most).toBeLessThan(30_000)
  } finally {
    await agent.close()
  }
}, 120_000)

it("copies a deck that still holds its picture as text into a template by file, and leaves the deck as it was", async () => {
  const agent = await agentOf(author)
  try {
    const made = await agent.run(`createDeck({ name: "Older" }); ${small}`)
    const { node, base } = await pictureOf(made.deck, author)
    const fills = [{ kind: "image", fit: "fill", asset: embeddedPngArt }]
    expect(
      await stack.edit(author, made.deck, [{ node: node!, prop: "fills", value: fills, base }] as never),
    ).toMatchObject({
      ok: true,
    })
    const template = await stack.seedTemplate(made.deck, author)
    expect((await stack.post(templateRoutes.publish.path, { template }, author)).ok).toBe(true)
    const used = await stack.post(templateRoutes.use.path, { template }, author)
    expect(used.ok, JSON.stringify(used)).toBe(true)
    const copy = await pictureOf(String(used.deck), author)
    expect(copy.asset).toMatch(/^[0-9a-f]{64}$/)
    expect(await mediaOf(String(used.deck))).toContain(copy.asset)
    const { rows } = await stack.admin.query<{ key: string }>(
      "select key from deck.media where deck = $1 and sha256 = $2",
      [used.deck, copy.asset],
    )
    expect(Buffer.from((await stack.store.read(rows[0]!.key))!)).toEqual(Buffer.from(doom.embeddedPng(embeddedPngArt)!))
    expect((await pictureOf(made.deck, author)).asset).toBe(embeddedPngArt)
  } finally {
    await agent.close()
  }
}, 120_000)
