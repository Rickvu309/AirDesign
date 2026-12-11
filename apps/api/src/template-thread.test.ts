import { doomRoutes, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

const clock = { reads: 0 }
const cpu = () => (clock.reads += 1) * 99

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack({ cpu, draw: () => 0.5 })
})

afterAll(async () => {
  await stack.close()
})

async function agentOf(who: Person): Promise<McpClient> {
  const client = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: who.cookie } },
    }),
  )
  return client
}

async function planted(owner: Person, blocks: number): Promise<string> {
  const deck = await stack.deckOf(owner)
  const agent = await agentOf(owner)
  const placed = await agent.callTool({
    name: "airdesign_execute",
    arguments: {
      deck,
      script: `for (let at = 0; at < ${String(blocks)}; at += 1) insert({ kind: "block", block: "kpi", parent: get().slides[0], box: { x: 40 + (at % 8) * 230, y: 40 + Math.floor(at / 8) * 120, w: 220, h: 0 } })`,
    },
  })
  await agent.close()
  expect(placed.isError ?? false).toBe(false)
  return deck
}

describe("making a template from a deck of many blocks", () => {
  it("answers another account's open, edit and agent read between its block builds", async () => {
    const owner = await stack.person("planter")
    const deck = await planted(owner, 30)
    const other = await stack.person("other")
    const theirs = await stack.deckOf(other)
    const mcp = await agentOf(other)
    const start = clock.reads
    let making = true
    const made = stack.post(templateRoutes.make.path, { deck, keepImages: false }, owner).finally(() => {
      making = false
    })
    const answeredAt: number[] = []
    const answer = async (work: Promise<unknown>) => {
      await work
      answeredAt.push(clock.reads)
    }
    let note = 0
    while (making) {
      note += 1
      const node = `n:${String(note)}`
      await answer(stack.post(doomRoutes.open.path, { deck: theirs }, other))
      await answer(
        stack.edit(other, theirs, [
          { node, prop: "type", value: "shape" },
          { node, prop: "parent", value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) } },
        ] as never),
      )
      await answer(mcp.callTool({ name: "airdesign_execute", arguments: { deck: theirs, script: "get()" } }))
    }
    await mcp.close()
    expect(await made).toMatchObject({ ok: true })
    const end = clock.reads
    expect(answeredAt.filter((at) => at > start + 1 && at < end).length).toBeGreaterThan(0)
  }, 300_000)
})
