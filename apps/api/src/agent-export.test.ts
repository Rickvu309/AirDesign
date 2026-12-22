import { shareRoutes } from "@airdesign/catalog"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { type Answer, type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
const people: Record<"owner" | "viewer" | "stranger", Person> = {} as never
let deck = ""
const track = vi.fn()

beforeAll(async () => {
  stack = await sharingStack({ track })
  people.owner = await stack.person("owner")
  people.viewer = await stack.person("viewer")
  people.stranger = await stack.person("stranger")
  deck = await stack.deckOf(people.owner)
  await stack.post(shareRoutes.share.path, { deck, email: people.viewer.email, role: "can-view" }, people.owner)
})

afterAll(async () => {
  await stack.close()
})

async function exportedBy(who: Person): Promise<Answer> {
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: who.cookie } },
    }),
  )
  try {
    const answer = await client.callTool({
      name: "airdesign_execute",
      arguments: { deck, script: 'exportDeck({ format: "pdf" })' },
    })
    return answer.structuredContent as Answer
  } finally {
    await client.close()
  }
}

const exportKeys = () => [...stack.store.objects.keys()].filter((key) => key.startsWith("exports/"))

describe("an agent exports only a deck its account can read", () => {
  it("hands a stranger's agent no file and no link", async () => {
    const before = exportKeys()
    const answer = await exportedBy(people.stranger)
    expect(answer).toMatchObject({ ok: false, refusal: "owner" })
    expect(answer).not.toHaveProperty("exports")
    expect(exportKeys()).toEqual(before)
    expect(track).not.toHaveBeenCalledWith(people.stranger.email, expect.objectContaining({ event: "deck_exported" }))
  })

  it.each(["owner", "viewer"] as const)(
    "hands the %s's agent a link that downloads the deck's PDF",
    async (who) => {
      const answer = await exportedBy(people[who])
      expect(answer.ok, JSON.stringify(answer)).toBe(true)
      const [made] = answer.exports as Answer[]
      expect(made).toMatchObject({ format: "pdf", file: expect.stringMatching(/\.pdf$/) })
      const bytes = stack.store.get(made!.url)
      expect(Buffer.from(bytes.subarray(0, 5)).toString("latin1")).toBe("%PDF-")
      expect(bytes.byteLength).toBe(made!.bytes)
      expect(stack.store.served(made!.url).headers["content-disposition"]).toContain(encodeURIComponent(made!.file))
      expect(track).toHaveBeenCalledWith(people[who].email, {
        event: "deck_exported",
        properties: { slides: 1, format: "pdf" },
      })
    },
    60_000,
  )
})
