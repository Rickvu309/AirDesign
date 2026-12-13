import { doomRoutes, shareRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { editDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"
import { standIn } from "./testing/stand-in.js"

let stack: SharingStack
let owner: Person
let viewer: Person
let editor: Person
let stranger: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
  viewer = await stack.person("viewer")
  editor = await stack.person("editor")
  stranger = await stack.person("stranger")
})

afterAll(async () => {
  await stack.close()
})

const measure = doom.measureWith({})
const claude: doom.Author = { kind: "agent", id: "claude", run: "outside", name: "Claude Code" }
const box = (x: number) => ({ x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })

const fold = async (who: Person, deck: string) =>
  doom.readFold((await stack.post(doomRoutes.open.path, { deck }, who)).fold)!
const edit = (who: Person, deck: string, body: doom.Edit) => stack.post(doomRoutes.edit.path, { deck, edit: body }, who)
const titleBox = async (deck: string) => doom.propOf((await fold(owner, deck)).nodes.get(startIds.title), "box")?.x

async function ranDeck(): Promise<string> {
  const deck = await stack.deckOf(owner)
  expect((await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-view" }, owner)).ok).toBe(
    true,
  )
  expect((await stack.post(shareRoutes.share.path, { deck, email: editor.email, role: "can-edit" }, owner)).ok).toBe(
    true,
  )
  const ran = await editDoom(
    stack.deck,
    {
      deck: deck as never,
      edit: {
        once: "outside-1",
        author: claude,
        phase: "start",
        writes: [{ node: startIds.title, prop: "box", value: box(40) }],
      },
    },
    standIn(owner.email, claude),
  )
  expect(ran.ok).toBe(true)
  return deck
}

async function turned(who: Person, deck: string, undone: boolean, once: string, asAgent = false) {
  const now = await fold(who, deck)
  const answer = await stack.post(doomRoutes.run.path, { deck, run: "outside" }, who)
  const author: doom.Author = asAgent ? claude : { kind: "person", id: who.email.slice(0, 8) }
  const send = (body: doom.Edit) =>
    asAgent
      ? editDoom(stack.deck, { deck: deck as never, edit: body }, standIn(who.email, claude))
      : edit(who, deck, body)
  const by = {
    author,
    once,
    measure,
    owned: new Set<doom.Rev>(),
  }
  const runUndo = { run: "outside", undone }
  if (undone) {
    const edits = answer.edits.map((raw: unknown, at: number) => doom.readRunEdit(raw, answer.replaced[at], now))
    const done = doom.undo(now, { run: edits }, { ...by, runUndo, readBase: now.rev })
    if (doom.isRefusal(done)) throw new Error(done.refused)
    return send(done.edit)
  }
  const turn = doom.readRunTurn(answer.undone, now)
  if (doom.isRefusal(turn)) throw new Error(turn.refused)
  const done = doom.redoRun(now, turn, { ...by, runUndo, readBase: now.rev })
  if (doom.isRefusal(done) || "changed" in done) throw new Error(JSON.stringify(done))
  return send(done.edit)
}

describe("undoing an outside agent's run from the editor", () => {
  it("lets the owner undo it, redo it exactly, and undo it again", async () => {
    const deck = await ranDeck()
    expect(await turned(owner, deck, true, "undo-1")).toMatchObject({ ok: true })
    expect(await titleBox(deck)).not.toBe(40)
    expect(await turned(owner, deck, false, "redo-1")).toMatchObject({ ok: true })
    expect(await titleBox(deck)).toBe(40)
    expect((await fold(owner, deck)).runs.get("outside")?.undone).toBe(false)
    expect(await turned(owner, deck, true, "undo-2")).toMatchObject({ ok: true })
    expect(await titleBox(deck)).not.toBe(40)
  })

  it("lets the owner redo their undo of a run the agent undid and redid before", async () => {
    const deck = await ranDeck()
    expect(await turned(owner, deck, true, "agent-undo", true)).toMatchObject({ ok: true })
    expect(await turned(owner, deck, false, "agent-redo", true)).toMatchObject({ ok: true })
    expect(await titleBox(deck)).toBe(40)
    expect(await turned(owner, deck, true, "person-undo")).toMatchObject({ ok: true })
    expect(await titleBox(deck)).not.toBe(40)
    expect(await turned(owner, deck, false, "person-redo")).toMatchObject({ ok: true })
    expect(await titleBox(deck)).toBe(40)
  })

  it("lets a person the deck is shared with to edit undo it, and refuses a viewer and a stranger", async () => {
    const deck = await ranDeck()
    await expect(turned(viewer, deck, true, "viewer-undo")).resolves.toMatchObject({ ok: false, refusal: "owner" })
    await expect(turned(stranger, deck, true, "stranger-undo")).rejects.toThrow()
    expect(await titleBox(deck)).toBe(40)
    expect(await turned(editor, deck, true, "editor-undo")).toMatchObject({ ok: true })
    expect(await titleBox(deck)).not.toBe(40)
  })

  it("tells when each run last changed the deck, to anyone who can open it", async () => {
    const deck = await ranDeck()
    const asked = { deck, runs: ["outside", "nobody"] }
    const answer = doomRoutes.runs.result(await stack.post(doomRoutes.runs.path, asked, viewer))
    if (!answer.ok) throw new Error(answer.refusal)
    expect(Object.keys(answer.times)).toEqual(["outside"])
    expect(Date.now() - Date.parse(answer.times.outside!)).toBeLessThan(60_000)
    expect(await stack.post(doomRoutes.runs.path, asked, stranger)).toMatchObject({ ok: false, refusal: "owner" })
  })
})
