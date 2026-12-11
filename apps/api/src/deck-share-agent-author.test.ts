import { doomRoutes, shareRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"

import { editDoom } from "./doom/doom-deck.js"
import { byAgent } from "./doom/edit-by.js"
import { startIds } from "./doom/doom-start.js"
import { agentKey } from "./oauth/agent-key.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"
import { standIn } from "./testing/stand-in.js"

let stack: SharingStack
let owner: Person
let editor: Person
let deck = ""

const ownerAgent = { kind: "agent", id: "owner-agent", name: "Claude", run: "owner-run" } as const

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
  editor = await stack.person("editor")
  deck = await stack.deckOf(owner)
  await stack.post(shareRoutes.share.path, { deck, email: editor.email, role: "can-edit" }, owner)
  const started = await editDoom(
    stack.deck,
    { deck: deck as never, edit: { once: "owner-run-start", author: ownerAgent, phase: "start", writes: [] } },
    standIn(owner.email, ownerAgent),
  )
  expect(started.ok).toBe(true)
})

afterAll(async () => {
  await stack.close()
})

const held = async () =>
  (
    await stack.admin.query<{ runs: unknown; rev: number; edits: number }>(
      `select runs, rev, (select count(*) from deck.doom_edit where deck = $1)::integer as edits
      from deck.doom where id = $1`,
      [deck],
    )
  ).rows[0]

const box = { x: 9, y: 9, w: 100, h: 50, rotation: 0, flipH: false, flipV: false }

it("lands no edit authored as an agent from a signed-in tab, so a collaborator cannot stop, start or add to another account's agent run", async () => {
  const before = await held()
  const asAgent = (who: Person, once: string, edit: Record<string, unknown>) =>
    stack.post(doomRoutes.edit.path, { deck, edit: { once, author: ownerAgent, writes: [], ...edit } }, who)
  for (const [who, once, edit] of [
    [editor, "stop", { phase: "stop" }],
    [editor, "add", { writes: [{ node: startIds.title, prop: "box", value: box }] }],
    [editor, "start", { phase: "start", author: { ...ownerAgent, run: "planted-run" } }],
    [owner, "own-tab", { writes: [{ node: startIds.title, prop: "box", value: box }] }],
  ] as const)
    expect(await asAgent(who, once, edit)).toMatchObject({ ok: false, refusal: "edit", refused: "shape" })
  expect(await held()).toEqual(before)
  expect(await stack.edit(editor, deck, [{ node: startIds.title, prop: "box", value: box }])).toMatchObject({
    ok: true,
  })
})

it("lands no edit through the agent route that names another agent, so one account's agent cannot write as another's", async () => {
  const before = await held()
  const intruder = agentKey("grant", "intruder-grant")
  for (const [once, edit] of [
    ["named-stop", { phase: "stop" }],
    ["named-add", { writes: [{ node: startIds.title, prop: "box", value: box }] }],
    ["named-person", { author: { kind: "person", id: "tab" } }],
  ] as const)
    expect(
      await editDoom(
        stack.deck,
        { deck: deck as never, edit: { once, author: ownerAgent, writes: [], ...edit } },
        byAgent(editor.email, intruder),
      ),
    ).toMatchObject({ ok: false, refusal: "edit", refused: "shape" })
  expect(await held()).toEqual(before)
})

it("lands no edit for an author value no mint made, though it has the shape and says yes to every edit", async () => {
  const before = await held()
  const lie = { email: editor.email, authors: () => true, proves: () => true }
  expect(
    await editDoom(
      stack.deck,
      { deck: deck as never, edit: { once: "shaped-stop", author: ownerAgent, writes: [], phase: "stop" } },
      lie as never,
    ),
  ).toMatchObject({ ok: false, refusal: "edit", refused: "shape" })
  expect(await held()).toEqual(before)
})
