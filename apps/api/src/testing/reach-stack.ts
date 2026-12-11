import { randomBytes } from "node:crypto"

import { doomRoutes, person, shareRoutes } from "@airdesign/catalog"
import { seededDraw } from "@airdesign/doom/testing"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import sharp from "sharp"

import { connected } from "./filled-account.js"
import { type Answer, type Person, sharingStack } from "./sharing-stack.js"
import type { PinnedNet, Resolved } from "../platform/pinned-net.js"

const afterKeptReads = Date.UTC(2100, 0, 1)

export type Said = {
  readonly conversation?: string
  readonly started?: number
  readonly words?: string
  readonly hosts?: readonly string[]
  readonly allowed?: readonly string[]
}

export async function reachStack() {
  const png = await sharp({ create: { width: 96, height: 64, channels: 3, background: { r: 51, g: 102, b: 153 } } })
    .png()
    .toBuffer()
  const asked: string[] = []
  const moves = new Map<string, string>()
  const net: PinnedNet = {
    resolve: async (host): Promise<readonly Resolved[]> => {
      asked.push(`dns ${host}`)
      return [{ address: "93.184.216.34", family: 4 }]
    },
    get: async (url) => {
      asked.push(url.href)
      const location = moves.get(url.href)
      return {
        status: location === undefined ? 200 : 302,
        location,
        length: png.length,
        body: (async function* () {
          yield new Uint8Array(png)
        })(),
        cancel: () => {},
      }
    },
  }
  const stack = await sharingStack({ imageNet: net, logoNet: net, draw: seededDraw(7) })
  const owner = await stack.person("owner")
  const collaborator = await stack.person("collab")
  const clients: Client[] = []

  async function agentOf(who: Person, caller: "aira" | "grant") {
    const headers =
      caller === "aira"
        ? { cookie: who.cookie }
        : {
            authorization: `Bearer ${(await connected({ base: stack.base, mails: [], store: stack.store }, who.cookie)).access}`,
          }
    const client = new Client({ name: "scripted-agent", version: "0.0.0" })
    await client.connect(new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), { requestInit: { headers } }))
    clients.push(client)
    const call = async (name: string, args: Record<string, unknown>, said: Said) =>
      (await client.callTool({ name, arguments: args, _meta: { [person.meta]: said } })).structuredContent as Answer
    return {
      state: (said: Said = {}, args: Record<string, unknown> = {}) => call("airdesign_get_app_state", args, said),
      execute: (deck: string | undefined, script: string, said: Said = {}) =>
        call("airdesign_execute", { ...(deck === undefined ? {} : { deck }), script }, said),
      undo: (deck: string, runId: string, said: Said = {}) => call("airdesign_undo_run", { deck, runId }, said),
    }
  }

  const rename = (deck: string, name: string) =>
    stack.admin.query("update deck.doom set name = $2 where id = $1", [deck, name])

  async function decks(secret: string, name = "Board plan", who: Person = owner) {
    const privateDeck = await stack.deckOf(who)
    const sharedDeck = await stack.deckOf(who)
    await stack.retitle(who, privateDeck, secret)
    await rename(privateDeck, name)
    await rename(sharedDeck, "Team update")
    await stack.post(shareRoutes.share.path, { deck: sharedDeck, email: collaborator.email, role: "can-edit" }, who)
    return { privateDeck, sharedDeck }
  }

  return {
    stack,
    owner,
    collaborator,
    asked,
    moves,
    agentOf,
    rename,
    decks,
    chat: (more: Said = {}): Said => ({
      conversation: `c${randomBytes(6).toString("hex")}`,
      started: afterKeptReads,
      ...more,
    }),
    foldOf: async (who: Person, deck: string) =>
      JSON.stringify((await stack.post(doomRoutes.open.path, { deck }, who)).fold),
    close: async () => {
      await Promise.all(clients.map((client) => client.close()))
      await stack.close()
    },
  }
}

export type ReachStack = Awaited<ReturnType<typeof reachStack>>

export const freshChat = () => ({
  [person.meta]: { conversation: `c${randomBytes(6).toString("hex")}`, started: afterKeptReads },
})

export const secretOf = () => `Board pay ${randomBytes(3).toString("hex")}: 4.2M`

export const insertText = (text: string) =>
  `insert({ parent: get().slides[0], kind: "text", text: ${JSON.stringify(text)} })`

export const insertPicture = (image: string) =>
  `insert({ parent: get().slides[0], kind: "picture", fill: { image: ${JSON.stringify(image)} } })`
