import { Client, InMemoryTransport } from "@modelcontextprotocol/client"
import { expect, it } from "vitest"

import { ObservedTools, type ToolCalled } from "./observe-tools.js"

const answers = {
  refused: {
    content: [{ type: "text" as const, text: "Private note" }],
    isError: true,
    structuredContent: { ok: false, refusal: "script", note: "Private note" },
  },
  succeeded: { content: [{ type: "text" as const, text: "done" }], structuredContent: { ok: true } },
  uncoded: { content: [{ type: "text" as const, text: "Private note" }], isError: true },
  numbered: {
    content: [{ type: "text" as const, text: "Private note" }],
    isError: true,
    structuredContent: { ok: false, refusal: 7 },
  },
}

async function observed(name: string) {
  const seen: [string, ...Parameters<ReturnType<ToolCalled>>][] = []
  const started: string[] = []
  let failed: unknown
  const server = new ObservedTools(
    { name: "observed", version: "0.0.0" },
    "",
    new Set(Object.keys(answers)),
    (tool) => {
      started.push(tool)
      return (ok, refusal) => void seen.push([tool, ok, refusal])
    },
  )
  for (const [tool, answer] of Object.entries(answers)) server.registerTool(tool, {}, () => answer)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: "observer-test", version: "0.0.0" })
  await server.connect(serverTransport)
  await client.connect(clientTransport)
  try {
    await client.callTool({ name }).catch((error: unknown) => (failed = error))
  } finally {
    await client.close()
    await server.close()
  }
  return { seen, started, failed }
}

it("passes the refusal code of a failed call and never its note", async () => {
  expect((await observed("refused")).seen).toEqual([["refused", false, "script"]])
})

it("passes no refusal for a call that succeeded", async () => {
  expect((await observed("succeeded")).seen).toEqual([["succeeded", true, undefined]])
})

it.each(["uncoded", "numbered"])("passes unknown for a failed %s call", async (name) => {
  const { seen, failed } = await observed(name)
  expect(failed).toBeUndefined()
  expect(seen).toEqual([[name, false, "unknown"]])
})

it("passes unknown for a JSON-RPC error", async () => {
  const { seen, failed } = await observed("missing")
  expect(failed).toBeInstanceOf(Error)
  expect(seen).toEqual([["unknown", false, "unknown"]])
})
