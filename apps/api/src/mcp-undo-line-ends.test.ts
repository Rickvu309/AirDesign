import { scriptOf } from "@airdesign/agent/testing/evals"
import { randomBytes } from "node:crypto"

import { mcpRoutes, readDeckId } from "@airdesign/catalog"
import { nodeId, readFold } from "@airdesign/doom"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { beforeAll, expect, it } from "vitest"

import { openDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { postgresInfo, serve, signInByCode } from "./testing/harness.js"

async function attachedLine() {
  const info = await postgresInfo()
  const session = openPool(info.session, "mcp-undo-session")
  const deck = openPool(info.deck, "mcp-undo-deck")
  const listen = new DeckListen(info.listen)
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  const mails: Mail[] = []
  const email = `undo${randomBytes(4).toString("hex")}@example.com`
  const server = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    send: async (mail) => {
      mails.push(mail)
    },
  })
  const close = async () => {
    await client.close()
    await server.close()
    await Promise.all([session.end(), deck.end(), listen.close()])
  }
  try {
    const cookie = await signInByCode(server.base, mails, email)
    await client.connect(
      new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, server.base), {
        requestInit: { headers: { cookie } },
      }),
    )
    const call = async (name: string, args: Record<string, unknown>) => {
      const { content, structuredContent: answer } = await client.callTool({
        name: `airdesign_${name}`,
        arguments: args,
      })
      if (typeof answer !== "object" || answer === null || !("ok" in answer) || answer.ok !== true)
        throw new Error(JSON.stringify(content))
      const fields: Record<string, unknown> = { ...answer }
      return fields
    }
    const created = await call("execute", { script: 'createDeck({ name: "Board" })' })
    const parsed = readDeckId(created.deck)
    if (!parsed.ok) throw new Error("no deck in tool answer")
    const id = parsed.deck
    const fold = async () => {
      const stored = await openDoom(deck, { deck: id }, email)
      const read = stored.ok ? readFold(stored.fold) : undefined
      if (read === undefined) throw new Error("could not open stored fold")
      return read
    }
    const slide = startIds.slide
    const original = { x: 230, y: 145 }
    const end = { x: 100, y: 350 }
    const madeLine = await call("execute", {
      deck: id,
      script: scriptOf([{ op: "insert", kind: "line", parent: slide, from: original, to: end, route: "straight" }]),
    })
    const line = addedId(madeLine.result)
    const madeFrame = await call("execute", {
      deck: id,
      script: scriptOf([{ op: "insert", kind: "frame", parent: slide, box: { x: 400, y: 200, w: 200, h: 100 } }]),
    })
    const target = addedId(madeFrame.result)
    const runId = madeFrame.runId
    if (typeof runId !== "string") throw new Error("no run in tool answer")
    await call("execute", {
      deck: id,
      runId,
      script: scriptOf([{ op: "update", target: line, from: { layer: target, side: "right" } }]),
    })
    return { id, line, target, runId, original, end, call, fold, close }
  } catch (error) {
    await close()
    throw error
  }
}

let attached: Awaited<ReturnType<typeof attachedLine>>
beforeAll(async () => {
  attached = await attachedLine()
  return attached.close
})

it("restores a connector's original free point when undoing one agent run", async () => {
  const { id, line, target, runId, original, end, call, fold } = attached
  expect((await fold()).nodes.get(line)).toMatchObject({ geometry: { start: { node: target, site: "r" }, end } })
  await call("undo_run", { deck: id, runId })
  const after = await fold()
  expect(after.nodes.get(target)).toMatchObject({ parent: null })
  expect(after.nodes.get(line)).toMatchObject({ geometry: { start: original, end } })
})

function addedId(id: unknown) {
  if (typeof id !== "string") throw new Error("no added layer in tool answer")
  return nodeId(id)
}
