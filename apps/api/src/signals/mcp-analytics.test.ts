import { createHmac } from "node:crypto"
import { gunzipSync } from "node:zlib"
import { Client, InMemoryTransport } from "@modelcontextprotocol/client"
import { McpServer } from "@modelcontextprotocol/server"
import { afterEach, expect, it, vi } from "vitest"
import { productVersion } from "@airdesign/catalog"
import { createSignals } from "./signals.js"

const secret = "test-user-secret-not-real"
const email = "owner@example.com"
const distinct_id = createHmac("sha256", secret).update(email).digest("hex")
const privateText = "Private slide title"

afterEach(() => {
  vi.unstubAllGlobals()
})

const noteSchema = {
  type: "object",
  properties: { deck: { type: "string" } },
  required: ["deck"],
  additionalProperties: false,
}

function notesServer(): McpServer {
  const server = new McpServer({ name: "notes", version: "0.0.0" })
  server.registerTool(
    "read_note",
    {
      description: "Read a note.",
      inputSchema: {
        "~standard": {
          version: 1 as const,
          vendor: "test",
          validate: (value: unknown) => ({ value }),
          jsonSchema: { input: () => noteSchema, output: () => noteSchema },
        },
      },
      annotations: { readOnlyHint: true },
    },
    async () => ({ content: [{ type: "text", text: privateText }] }),
  )
  return server
}

async function connected(server: McpServer): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

function sentEvents(fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>): Record<string, any>[] {
  return fetch.mock.calls.flatMap(([, options]) => {
    const body = options?.body
    const text = typeof body === "string" ? body : gunzipSync(Buffer.from(body as Uint8Array)).toString()
    const parsed = JSON.parse(text)
    return Array.isArray(parsed.batch) ? parsed.batch : [parsed]
  })
}

it("reports each MCP tool call under the opaque account id and its build, without arguments, results or the email", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response("{}"))
  vi.stubGlobal("fetch", fetch)
  const commit = "4acc95d3ec1b2a7f0e9d8c6b5a4f3e2d1c0b9a87"
  const signals = createSignals({ key: "phc_example", secret, internalEmails: email, commit })
  const instrumented = notesServer()
  signals.mcp(instrumented, email, "Example Client")
  const client = await connected(instrumented)
  const plain = await connected(notesServer())

  expect((await client.listTools()).tools).toEqual((await plain.listTools()).tools)
  const result = await client.callTool({ name: "read_note", arguments: { deck: privateText } })
  expect(result.content).toEqual([{ type: "text", text: privateText }])
  await expect(client.callTool({ name: "Q3 board plan", arguments: {} })).rejects.toThrow("not found")
  await client.close()
  await plain.close()
  await signals.drain()

  const events = sentEvents(fetch)
  const calls = events.filter((event) => event.event === "$mcp_tool_call")
  expect(calls).toHaveLength(1)
  expect(calls[0]?.distinct_id).toBe(distinct_id)
  expect(calls[0]?.options).toEqual({ process_person_profile: false })
  expect(calls[0]?.properties).toMatchObject({
    $mcp_tool_name: "read_note",
    $mcp_client_name: "Example Client",
    $mcp_is_error: false,
    commit,
    version: productVersion,
    internal: true,
    $geoip_disable: true,
  })
  for (const withheld of [
    "$mcp_parameters",
    "$mcp_response",
    "$mcp_intent",
    "$mcp_error_message",
    "$mcp_client_user_agent",
  ])
    expect(calls[0]?.properties).not.toHaveProperty(withheld)
  expect(events.filter((event) => event.event === "$mcp_unknown_tool").map((event) => event.properties)).toEqual([
    expect.objectContaining({ $mcp_tool_name: "unknown", $mcp_resource_name: "unknown" }),
  ])
  expect(JSON.stringify(events)).not.toContain(email)
  expect(JSON.stringify(events)).not.toContain(privateText)
  expect(JSON.stringify(events)).not.toContain("Q3 board plan")
})

it("instruments nothing without a project key", () => {
  const server = notesServer()
  expect(() => createSignals({ secret }).mcp(server, email, "Example Client")).not.toThrow()
})
