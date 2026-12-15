import { templateRoutes } from "@airdesign/catalog"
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
  (await stack.admin.query<{ sha256: string }>("select sha256 from deck.media where deck = $1", [deck])).rows.map(
    (row) => row.sha256,
  )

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
    expect(await mediaOf(made.deck)).toEqual([stored])

    const failed = await agent.run(`${placed(7)}\nthrow new Error("stop")`, made.deck)
    expect(failed.ok).toBe(false)
    expect(await mediaOf(made.deck)).toEqual([stored])

    const template = await stack.seedTemplate(made.deck, author)
    expect((await stack.post(templateRoutes.publish.path, { template }, author)).ok).toBe(true)
    const used = await stack.post(templateRoutes.use.path, { template }, author)
    expect(used.ok, JSON.stringify(used)).toBe(true)
    expect(await mediaOf(String(used.deck))).toEqual([stored])
    const turned = await agent.run(
      `update({ target: ${JSON.stringify(made.result)}, props: { camera: { azimuth: 80, elevation: 30 } } })`,
      String(used.deck),
    )
    expect(turned.ok, JSON.stringify(turned).slice(0, 400)).toBe(true)
  } finally {
    await agent.close()
  }
}, 120_000)
