import { randomBytes } from "node:crypto"
import { doomRoutes, mcpRoutes } from "@airdesign/catalog"
import { bytesOf, limits } from "@airdesign/doom"
import { blocks } from "@airdesign/taste"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, it } from "vitest"
import { DeckListen, openPool, type Mail } from "../index.js"
import { blockUndoInputs } from "./block-undo-inputs.js"
import { ask, postgresInfo, serve, signInByCode } from "./harness.js"

function shard<T>(items: readonly T[], file: number, total: number): readonly T[] {
  if (total <= 1) return items
  return items.filter((_, index) => index % total === file - 1)
}

export function testBlockUndoSizes(file = 1, total = 1) {
  const entries = shard(blocks(), file, total)
  if (entries.length === 0) throw new Error(`no blocks in block-undo-size file ${String(file)} of ${String(total)}`)

  let base = ""
  let cookie = ""
  let now = Date.now()
  let close = async () => {}
  const client = new Client({ name: "block-budget", version: "0.0.0" })
  const records = new Map<string, number>()

  beforeAll(async () => {
    const info = await postgresInfo()
    const session = openPool(info.session, "block-undo-session")
    const stored = openPool(info.deck, "block-undo-deck")
    const listen = new DeckListen(info.listen)
    const mail: Mail[] = []
    const app = await serve({
      session,
      deck: stored,
      listen,
      now: () => now,
      publicOrigin: "https://app.example",
      siteOrigin: "https://site.example",
      send: async (sent) => void mail.push(sent),
    })
    close = async () => {
      await client.close()
      await app.close()
      await Promise.all([listen.close(), session.end(), stored.end()])
    }
    base = app.base
    cookie = await signInByCode(base, mail, `undo-${randomBytes(8).toString("hex")}@example.com`)
    await client.connect(
      new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), {
        requestInit: { headers: { cookie, connection: "close" } },
      }),
    )
  })

  afterAll(async () => {
    for (const [name, size] of [...records].sort((a, b) => b[1] - a[1]))
      process.stdout.write(`block undo ${name} ${size}\n`)
    await close()
  })

  async function execute(args: Record<string, unknown>) {
    const { structuredContent: answer } = await client.callTool({ name: "airdesign_execute", arguments: args })
    expect(answer).toMatchObject({ ok: true })
    if (typeof answer !== "object" || answer === null) throw new Error("Execute returned no fields")
    return { ...answer } as Record<string, unknown>
  }

  it.each(entries)(
    "keeps $name under half the undo record limit with large accepted inputs",
    async (entry) => {
      now += 5 * 60_000
      const { deck: current } = await execute({ script: 'createDeck({ name: "Undo budget" })' })
      let biggest = 0
      for (const { box, props } of blockUndoInputs(entry)) {
        const { result: slide } = await execute({ deck: current, script: 'insert({ kind: "slide" })' })
        const { runId } = await execute({
          deck: current,
          script: `insert({ kind: "block", block: ${JSON.stringify(entry.name)}, parent: ${JSON.stringify(slide)}, box: ${JSON.stringify(box)}, ...${JSON.stringify(props)} })`,
        })
        const log = await ask(base, "POST", doomRoutes.run.path, { deck: current, run: runId }, cookie)
        expect(log.json).toMatchObject({ ok: true })
        biggest = Math.max(biggest, bytesOf(log.text))
      }
      records.set(entry.name, biggest)
      expect(biggest).toBeLessThan(limits.body / 2)
    },
    30_000,
  )
}
