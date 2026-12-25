import { randomBytes } from "node:crypto"

import { airaAskTool, airaPlanTool, countryHeader, mcpRoutes } from "@airdesign/catalog"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, it } from "vitest"

import { airaSystems } from "./aira/aira-systems.js"
import { Replay } from "./testing/aira-replay.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const deck = "airadeck"
const adminEmail = `ada${randomBytes(6).toString("hex")}@example.com`
const mails: Mail[] = []
const replay = new Replay()
let main = ""
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "aira-tools-session")
  const deckPool = openPool(info.deck, "aira-tools-deck")
  const listen = new DeckListen(info.listen)
  const served = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck: deckPool,
    listen,
    send: async (mail) => {
      mails.push(mail)
    },
    aira: {
      on: true,
      key: "test-key-not-real",
      secret: "test-user-secret-not-real-0123456789abcdef",
      transport: replay.transport,
      log: () => {},
    },
    admin: {
      settings: {
        emails: [adminEmail],
        sentry: undefined,
        posthog: undefined,
        github: undefined,
        intercom: undefined,
        linear: undefined,
      },
      team: [],
    },
  })
  main = served.base
  close = async () => {
    await served.close()
    await listen.close()
    await session.end()
    await deckPool.end()
  }
})

afterAll(async () => {
  await close()
})

type Listed = Awaited<ReturnType<McpClient["listTools"]>>["tools"][number]

function modelSees(tool: Listed): boolean {
  const visibility = (tool._meta?.ui as { visibility?: readonly string[] } | undefined)?.visibility
  return visibility === undefined || visibility.includes("model")
}

it("gives Aira the model's MCP tools and instructions plus private plan and question tools", async () => {
  const cookie = await signInByCode(main, mails, `aira${randomBytes(6).toString("hex")}@example.com`)
  const client = new McpClient({ name: "parity", version: "0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, main), { requestInit: { headers: { cookie } } }),
  )
  try {
    const { tools } = await client.listTools()
    const instructions = client.getInstructions()
    expect(instructions).toContain("read `air-mode`, or `new-page` for a page, with airdesign_read_skill")
    replay.play({ name: "turn.sse" })
    const body = { deck, messages: [{ role: "user", content: "How should slide two open?" }] }
    expect((await ask(main, "POST", "/aira/turn", body, cookie, { [countryHeader]: "VN" })).status).toBe(200)
    const call = replay.calls.at(-1)?.call
    expect(tools.filter(modelSees).length).toBeLessThan(tools.length)
    expect(call?.tools).toEqual([
      ...tools
        .filter(modelSees)
        .map(({ name, description, inputSchema }) => ({ name, description, input_schema: inputSchema })),
      airaPlanTool,
      airaAskTool,
    ])
    expect(tools.some((tool) => tool.name === airaPlanTool.name || tool.name === airaAskTool.name)).toBe(false)
    expect(call?.system).toContain('<guide name="air-mode">\n# Air mode')
    expect(call?.system).not.toContain(deck)
    expect(call?.messages[0]).toEqual({
      role: "user",
      content: [
        { type: "text", text: `The deck for this conversation is ${deck}.` },
        { type: "text", text: "How should slide two open?" },
      ],
    })
    const read = await client.callTool({ name: "airdesign_read_skill", arguments: { name: "air-mode" } })
    expect(read.structuredContent).toMatchObject({ name: "air-mode", text: expect.stringMatching(/^# Air mode/) })
    expect(JSON.stringify(read.structuredContent)).not.toContain("<guide name=")
    expect(call?.system).not.toContain("Read the open deck before editing.")
  } finally {
    await client.close()
  }
})

it("gives Aira the system every agent had, with one line more for an admin", async () => {
  const systemFor = async (email: string) => {
    const cookie = await signInByCode(main, mails, email)
    replay.play({ name: "turn.sse" })
    const body = { deck, messages: [{ role: "user", content: "How is AirDesign doing?" }] }
    expect((await ask(main, "POST", "/aira/turn", body, cookie, { [countryHeader]: "VN" })).status).toBe(200)
    return replay.calls.at(-1)?.call.system
  }
  expect(await systemFor(`aira${randomBytes(6).toString("hex")}@example.com`)).toBe(airaSystems.deck)
  const admin = await systemFor(adminEmail)
  expect(admin?.startsWith(`${airaSystems.deck}\n`)).toBe(true)
  expect(admin).toContain("`admin` skill")
})

it("gives Aira the page guide in the owner's page, and the deck guide in a deck or in a page they cannot open", async () => {
  const signedIn = () => signInByCode(main, mails, `aira${randomBytes(6).toString("hex")}@example.com`)
  const [owner, stranger] = [await signedIn(), await signedIn()]
  const create = async (product: "deck" | "page") => {
    const made = `${product}${randomBytes(6).toString("hex")}`
    expect((await ask(main, "POST", "/doom/create", { deck: made, product }, owner)).status).toBe(200)
    return made
  }
  const systemIn = async (file: string, cookie: string) => {
    replay.play({ name: "turn.sse" })
    const body = { deck: file, messages: [{ role: "user", content: "Make a poster for our jazz night" }] }
    expect((await ask(main, "POST", "/aira/turn", body, cookie, { [countryHeader]: "VN" })).status).toBe(200)
    return replay.calls.at(-1)?.call.system
  }
  const page = await create("page")
  expect(await systemIn(page, owner)).toBe(airaSystems.page)
  expect(await systemIn(await create("deck"), owner)).toBe(airaSystems.deck)
  expect(await systemIn(page, stranger)).toBe(airaSystems.deck)
})
