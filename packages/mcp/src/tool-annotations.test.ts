import { memoryDecks, started } from "@airdesign/agent/testing/evals"
import { Client, InMemoryTransport } from "@modelcontextprotocol/client"
import { expect, it } from "vitest"

import { createServer, type ViewHost } from "./index.js"

const unanswered = async () => ({ ok: false, refusal: "deck" })
const view: ViewHost = { open: unanswered, since: unanswered, screenshots: unanswered, media: unanswered }

async function listed() {
  let minted = 0
  const server = createServer(
    { agent: "aira", mint: () => `minted${String((minted += 1))}` },
    memoryDecks(started),
    { app: "https://studio.example", site: "https://site.example" },
    view,
  )
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await server.connect(serverTransport)
  await client.connect(clientTransport)
  try {
    return (await client.listTools()).tools
  } finally {
    await client.close()
    await server.close()
  }
}

const hints = ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"] as const

it("gives every tool it lists a title, a name of at most 64 characters and all four hints", async () => {
  const tools = await listed()
  expect(tools.length).toBeGreaterThan(7)
  for (const tool of tools) {
    expect(tool.name.length, tool.name).toBeLessThanOrEqual(64)
    expect(tool.title?.trim(), tool.name).toBeTruthy()
    for (const hint of hints) expect(typeof tool.annotations?.[hint], `${tool.name} ${hint}`).toBe("boolean")
    if (tool.annotations?.readOnlyHint === true) expect(tool.annotations.destructiveHint, tool.name).toBe(false)
  }
})

it("marks what each tool does to a person's decks and the world outside them", async () => {
  const tools = await listed()
  const named = (hint: (typeof hints)[number], value: boolean) =>
    tools.filter((tool) => tool.annotations?.[hint] === value).map((tool) => tool.name)
  expect(named("readOnlyHint", false)).toEqual([
    "airdesign_execute",
    "airdesign_send_feedback",
    "airdesign_stop_run",
    "airdesign_undo_run",
    "airdesign_view_screenshots",
  ])
  expect(named("destructiveHint", true)).toEqual(["airdesign_execute", "airdesign_undo_run"])
  expect(named("openWorldHint", true)).toEqual(["airdesign_execute", "airdesign_send_feedback"])
  expect(named("idempotentHint", false)).toEqual(["airdesign_execute", "airdesign_send_feedback"])
})
