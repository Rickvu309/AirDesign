import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { gunzipSync } from "node:zlib"
import Anthropic from "@anthropic-ai/sdk"
import { imageUploadUrl, presentPagePath, productVersion } from "@airdesign/catalog"
import { Client, InMemoryTransport } from "@modelcontextprotocol/client"
import { McpServer, WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server"
import * as Sentry from "@sentry/node"
import { afterAll, beforeAll, expect, it } from "vitest"
import { startSentry } from "./sentry.js"

const presentToken = "Qx7_kP2mZr9aBcDeFgHiJk"
const uploadToken = "uploadTokenOnlyTheAgentHolds42"
const deckText = "Quarterly plan only the owner reads"
const commit = "4acc95d3ec1b2a7f0e9d8c6b5a4f3e2d1c0b9a87"
const received: string[] = []
let receiver: Server
let origin = ""

const reply = {
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-haiku-5-5",
  content: [{ type: "text", text: `Here is ${deckText}` }],
  stop_reason: "end_turn",
  stop_sequence: null,
  usage: { input_tokens: 3, output_tokens: 4 },
}

beforeAll(async () => {
  receiver = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on("data", (chunk: Buffer) => chunks.push(chunk))
    req.on("end", () => {
      const body = Buffer.concat(chunks)
      const text = req.headers["content-encoding"] === "gzip" ? gunzipSync(body).toString() : body.toString()
      if (req.url?.startsWith("/v1/messages")) {
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(reply))
        return
      }
      received.push(text)
      res.writeHead(200).end("{}")
    })
  })
  await new Promise<void>((resolve) => receiver.listen(0, "127.0.0.1", resolve))
  origin = `http://127.0.0.1:${String((receiver.address() as AddressInfo).port)}`
  startSentry({ dsn: `http://public@${origin.slice("http://".length)}/1`, environment: "development", commit })
})

afterAll(async () => {
  await Sentry.close(2_000)
  await new Promise<void>((resolve) => receiver.close(() => resolve()))
})

const scriptSchema = { type: "object", properties: { script: { type: "string" } }, additionalProperties: false }
const anything = {
  "~standard": {
    version: 1 as const,
    vendor: "test",
    validate: (value: unknown) => ({ value }),
    jsonSchema: { input: () => scriptSchema, output: () => scriptSchema },
  },
}

async function calledTool(): Promise<void> {
  const server = Sentry.wrapMcpServerWithSentry(new McpServer({ name: "airdesign", version: "0.0.0" }))
  server.registerTool("airdesign_execute", { description: "Run a script.", inputSchema: anything }, async () => ({
    content: [{ type: "text", text: `${deckText}. Upload with ${imageUploadUrl(origin, uploadToken)}` }],
  }))
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: "agent", version: "0.0.0" })
  await server.connect(serverSide)
  await client.connect(clientSide)
  await client.callTool({ name: "airdesign_execute", arguments: { script: `insert({ text: "${deckText}" })` } })
  await client.close()
}

async function askedModel(): Promise<void> {
  const model = Sentry.instrumentAnthropicAiClient(new Anthropic({ apiKey: "not-a-real-key", baseURL: origin }))
  await Sentry.startSpan({ name: "aira turn" }, () =>
    model.messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 16,
      messages: [{ role: "user", content: `Rewrite ${deckText}` }],
    }),
  )
}

it("sends errors and traces with their release, and no token, sign-in link or deck text", async () => {
  await calledTool()
  await askedModel()
  Sentry.addBreadcrumb({ category: "fetch", data: { url: `${origin}/sign-in/link?token=${uploadToken}` } })
  Sentry.startSpan({ name: `GET ${presentPagePath(presentToken)}` }, () =>
    Sentry.captureException(new Error(`The present link ${presentPagePath(presentToken)} failed`)),
  )
  await Sentry.flush(5_000)
  const sent = received.join("\n")
  expect(sent).toContain(`airdesign@${productVersion}+${commit}`)
  expect(sent).toContain("airdesign_execute")
  expect(sent).toContain("claude-haiku-5-5")
  expect(sent).toContain("/p/[Filtered]")
  for (const secret of [presentToken, uploadToken, deckText]) expect(sent).not.toContain(secret)
})

it("refuses an MCP request that cannot take the answer, and reports no error of ours", async () => {
  const server = Sentry.wrapMcpServerWithSentry(new McpServer({ name: "airdesign", version: "0.0.0" }))
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined })
  transport.onerror = () => undefined
  await server.connect(transport)
  const answer = await transport.handleRequest(
    new Request(`${origin}/mcp`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }),
  )
  expect(answer.status).toBe(406)
  Sentry.captureException(new Error("Our own MCP failure"))
  await Sentry.flush(5_000)
  await server.close()
  const sent = received.join("\n")
  expect(sent).toContain('"value":"Our own MCP failure"')
  expect(sent).not.toContain('"value":"Not Acceptable')
})
