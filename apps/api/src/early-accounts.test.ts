import { randomBytes } from "node:crypto"
import { deckRoutes, doomRoutes, formatHeaders } from "@airdesign/catalog"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, it } from "vitest"
import { startIds } from "./doom/doom-start.js"
import { ask } from "./testing/harness.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

const early: string[] = []
let stack: SharingStack
let first: Person
let other: Person

beforeAll(async () => {
  stack = await sharingStack({ films: early })
  first = await stack.person("first")
  other = await stack.person("other")
  early.push(first.email)
})

afterAll(() => stack.close())

const accountIn = async (who: Person) =>
  ((await ask(stack.base, "POST", deckRoutes.list.path, {}, who.cookie, formatHeaders)).json as { account: unknown })
    .account
const makes = async (who: Person) => {
  const deck = `early${randomBytes(6).toString("hex")}`
  return { deck, answer: await stack.post(doomRoutes.create.path, { deck, product: "motion" }, who) }
}

it("opens films to the account in the setting alone, and closes them without touching what was made", async () => {
  expect(await accountIn(first)).toEqual({ email: first.email, videos: true })
  expect(await accountIn(other)).toEqual({ email: other.email })
  const { deck, answer } = await makes(first)
  expect(answer).toMatchObject({ ok: true })
  expect((await makes(other)).answer).toMatchObject({ ok: false, refusal: "field", field: "product" })

  early.length = 0
  try {
    expect(await accountIn(first)).toEqual({ email: first.email })
    expect((await makes(first)).answer).toMatchObject({ ok: false, refusal: "field", field: "product" })
    expect(await stack.post(doomRoutes.open.path, { deck }, first)).toMatchObject({ ok: true })
    expect(await stack.edit(first, deck, [{ node: startIds.slide, prop: "name", value: "Still mine" }])).toMatchObject({
      ok: true,
    })
  } finally {
    early.push(first.email)
  }
})

it("tells an outside agent of an account that isn't in the setting nothing of films", async () => {
  const agent = new Client({ name: "airdesign-test", version: "0.0.0" })
  await agent.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: other.cookie } },
    }),
  )
  const read = async (args: Record<string, unknown>) =>
    JSON.stringify((await agent.callTool({ name: "airdesign_read_skill", arguments: args })).structuredContent)
  const heard = {
    instructions: agent.getInstructions() ?? "",
    tools: JSON.stringify((await agent.listTools()).tools),
    guides: await read({}),
    deck: await read({ name: "air-mode" }),
    page: await read({ name: "new-page" }),
  }
  await agent.close()
  for (const [where, text] of Object.entries(heard)) {
    expect(text.length, where).toBeGreaterThan(100)
    expect(text.match(/.{0,60}\b(?:films?|videos?|launch video)\b.{0,60}/giu) ?? [], where).toEqual([])
  }
})
