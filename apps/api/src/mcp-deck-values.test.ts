import { guestRoutes, presentFoldPath, presentRoutes, shareRoutes } from "@airdesign/catalog"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask } from "./testing/harness.js"
import { type Answer, type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"
import { freshChat } from "./testing/reach-stack.js"

let stack: SharingStack
let owner: Person
let viewer: Person
let editor: Person
const clients: Client[] = []

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
  viewer = await stack.person("viewer")
  editor = await stack.person("editor")
})

afterAll(async () => {
  await Promise.all(clients.map((client) => client.close()))
  await stack.close()
})

async function agentOf(who: Person) {
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: who.cookie } },
    }),
  )
  clients.push(client)
  return async (script: string, deck?: string) =>
    (
      await client.callTool({
        name: "airdesign_execute",
        arguments: { script, ...(deck === undefined ? {} : { deck }) },
        _meta: freshChat(),
      })
    ).structuredContent as Answer
}

it("lets the owner and an editor set and clear a deck's own values, refuses a viewer as update does, and sends no signed-out viewer the map", async () => {
  const own = await agentOf(owner)
  const made = await own('createDeck({ name: "Brand", style: "consulting" })')
  const deck = made.deck as string
  await own(
    'const s = get().slides[0]; insert({ parent: s, kind: "shape", shape: "rect", radius: "{radius.card}", box: { x: 0, y: 0, w: 200, h: 200 } })',
    deck,
  )
  await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-view" }, owner)
  await stack.post(shareRoutes.share.path, { deck, email: editor.email, role: "can-edit" }, owner)

  const asViewer = await agentOf(viewer)
  const refused = await asViewer('variables({ values: { "radius.card": 14 } })', deck)
  const updated = await asViewer('update({ target: get().slides[0], name: "Mine" })', deck)
  expect(refused).toMatchObject({ ok: false, refusal: updated.refusal, note: updated.note })

  const asEditor = await agentOf(editor)
  expect(await asEditor('variables({ values: { "radius.card": 14, "gap.group": 32 } }).values', deck)).toMatchObject({
    ok: true,
    result: { "radius.card": 14, "gap.group": 32 },
  })
  const cleared = await asViewer('variables({ values: { "radius.card": null } })', deck)
  expect(cleared).toMatchObject({ ok: false, refusal: updated.refusal, note: updated.note })
  expect(await own('variables({ values: { "gap.group": null } }).values', deck)).toMatchObject({
    ok: true,
    result: { "radius.card": 14 },
  })
  expect(await own("variables({}).values", deck)).toMatchObject({ result: { "radius.card": 14 } })

  const { token } = await stack.post(presentRoutes.link.path, { deck, on: true }, owner)
  const present = await ask(stack.base, "GET", presentFoldPath(token as string))
  expect(present.status).toBe(200)
  expect(present.text).toContain('"radius":14')
  expect(present.text).not.toContain('"values"')
  await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-view" }, owner)
  const guest = await ask(stack.base, "GET", `${guestRoutes.fold.path}?deck=${deck}`)
  expect(guest.status).toBe(200)
  expect(guest.text).toContain('"radius":14')
  expect(guest.text).not.toContain('"values"')
  expect(guest.text).not.toContain('radius.card":14')
})
