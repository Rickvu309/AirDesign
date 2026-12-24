import { doomRoutes, shareRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { account, address, connected, grant, startAgents, type Account, type Agent } from "./testing/agents-drive.js"
import { ask, postgresInfo } from "./testing/harness.js"

let stop = async () => {}

beforeAll(async () => {
  stop = await startAgents()
})

afterAll(async () => {
  await stop()
})

const staleNote = "A person changed this property since you read the deck."

async function agentOf(owner: Account, name: string): Promise<Agent> {
  return connected({ authorization: `Bearer ${await grant(owner, name)}` })
}

async function foldOf(deck: string, by: Account): Promise<doom.Doom> {
  const opened = await ask(address.base, "POST", doomRoutes.open.path, { deck }, by.cookie)
  const folded = doomRoutes.open.result(opened.json)
  if (!folded.ok) throw new Error(JSON.stringify(opened.json))
  return folded.fold
}

async function words(deck: string, by: Account, layer: string): Promise<string | undefined> {
  const fold = await foldOf(deck, by)
  return doom.propOf(fold.nodes.get(layer as doom.NodeId), "text")?.chars
}

let typings = 0

async function personTypes(deck: string, by: Account, layer: string, chars: string): Promise<void> {
  const fold = await foldOf(deck, by)
  const base = fold.revs.get(layer as doom.NodeId)?.get("text")
  const typed = await ask(
    address.base,
    "POST",
    doomRoutes.edit.path,
    {
      deck,
      edit: {
        once: `typed-${String((typings += 1))}`,
        author: { kind: "person", id: "tab" },
        writes: [
          {
            node: layer,
            prop: "text",
            value: doom.textFromMarkdown(chars, "body"),
            ...(base === undefined ? {} : { base }),
          },
        ],
      },
    },
    by.cookie,
  )
  expect(typed.json).toMatchObject({ ok: true })
}

type Started = { readonly deck: string; readonly slide: string; readonly lead: string }

async function started(agent: Agent): Promise<Started> {
  const created = await agent.call("execute", { script: "createDeck()" })
  expect(created.ok, created.said).toBe(true)
  const deck = created.body.deck as string
  const slide = (created.body.slides as string[])[0]!
  const inserted = await agent.call("execute", {
    deck,
    script: `insert({ parent: "${slide}", kind: "text", text: "Original", box: { x: 160, y: 200, w: 800, h: 80 } })`,
  })
  expect(inserted.ok, inserted.said).toBe(true)
  return { deck, slide, lead: inserted.body.result as string }
}

const reads = (agent: Agent, deck: string, layer: string) =>
  agent.call("execute", { deck, script: `get({ target: "${layer}" })` })

const writes = (agent: Agent, deck: string, layer: string, chars: string) =>
  agent.call("execute", { deck, script: `update({ target: "${layer}", text: ${JSON.stringify(chars)} })` })

function refusedStale(answer: Awaited<ReturnType<Agent["call"]>>, layer: string): void {
  expect(answer.ok).toBe(false)
  expect(answer.body).toMatchObject({ ok: false, refusal: "stale", node: layer, prop: "text" })
  expect(answer.text).toContain(staleNote)
}

describe("an agent's read of a deck on Postgres", () => {
  it("refuses a write over text a person typed after the agent's last read, and keeps the person's text", async () => {
    const owner = await account()
    const agent = await agentOf(owner, "claude")
    const { deck, lead } = await started(agent)
    expect((await reads(agent, deck, lead)).ok).toBe(true)
    await personTypes(deck, owner, lead, "Person's words")
    const before = (await foldOf(deck, owner)).rev

    refusedStale(await writes(agent, deck, lead, "Agent's words"), lead)
    expect(await words(deck, owner, lead)).toBe("Person's words")
    expect((await foldOf(deck, owner)).rev).toBe(before)
    refusedStale(await writes(agent, deck, lead, "Agent's words"), lead)
  })

  it("lands the write once the agent reads the deck again", async () => {
    const owner = await account()
    const agent = await agentOf(owner, "claude")
    const { deck, lead } = await started(agent)
    expect((await reads(agent, deck, lead)).ok).toBe(true)
    await personTypes(deck, owner, lead, "Person's words")

    const read = await reads(agent, deck, lead)
    expect(read.ok, read.said).toBe(true)
    expect(JSON.stringify(read.body.result)).toContain("Person's words")
    const landed = await writes(agent, deck, lead, "Agent's words")
    expect(landed.ok, landed.said).toBe(true)
    expect(await words(deck, owner, lead)).toBe("Agent's words")
  })

  it("lands a write to another layer than the one the person typed in, without a new read", async () => {
    const owner = await account()
    const agent = await agentOf(owner, "claude")
    const { deck, slide, lead } = await started(agent)
    const other = await agent.call("execute", {
      deck,
      script: `insert({ parent: "${slide}", kind: "text", text: "Other", box: { x: 160, y: 600, w: 800, h: 80 } })`,
    })
    expect(other.ok, other.said).toBe(true)
    const second = other.body.result as string
    expect((await reads(agent, deck, lead)).ok).toBe(true)
    await personTypes(deck, owner, lead, "Person's words")

    const landed = await writes(agent, deck, second, "Agent's words")
    expect(landed.ok, landed.said).toBe(true)
    expect(await words(deck, owner, second)).toBe("Agent's words")
    expect(await words(deck, owner, lead)).toBe("Person's words")
    refusedStale(await writes(agent, deck, lead, "Agent's words"), lead)
  })

  it("refuses a run's write over words another run saved after it started, and leaves the deck and its runs as they were", async () => {
    const owner = await account()
    const first = await agentOf(owner, "claude")
    const second = await agentOf(owner, "codex")
    const { deck, lead } = await started(first)
    const { runId } = (await writes(first, deck, lead, "First")).body
    expect((await writes(second, deck, lead, "Second")).ok).toBe(true)
    const before = await foldOf(deck, owner)

    const late = await first.call("execute", {
      deck,
      runId,
      script: `update({ target: "${lead}", text: "Late" })`,
    })

    expect(late.body).toMatchObject({ ok: false, refusal: "stale", node: lead, prop: "text" })
    expect(late.text).toContain("Another run changed this property after your run started")
    expect(await words(deck, owner, lead)).toBe("Second")
    const after = await foldOf(deck, owner)
    expect(after.rev).toBe(before.rev)
    expect(doom.runsToJson(after.runs)).toEqual(doom.runsToJson(before.runs))

    expect((await reads(first, deck, lead)).ok).toBe(true)
    const landed = await writes(first, deck, lead, "First again")
    expect(landed.ok, landed.said).toBe(true)
    expect(await words(deck, owner, lead)).toBe("First again")
  })

  it("never counts one agent's read for another agent of the same person", async () => {
    const owner = await account()
    const first = await agentOf(owner, "claude")
    const second = await agentOf(owner, "codex")
    const { deck, lead } = await started(first)
    expect((await reads(second, deck, lead)).ok).toBe(true)
    await personTypes(deck, owner, lead, "Person's words")
    expect((await reads(first, deck, lead)).ok).toBe(true)

    refusedStale(await writes(second, deck, lead, "Second's words"), lead)
    expect(await words(deck, owner, lead)).toBe("Person's words")
    const landed = await writes(first, deck, lead, "First's words")
    expect(landed.ok, landed.said).toBe(true)
    expect(await words(deck, owner, lead)).toBe("First's words")
  })

  it("never counts one person's agent's read for another person's agent on a shared deck", async () => {
    const owner = await account()
    const editor = await account()
    const ours = await agentOf(owner, "claude")
    const theirs = await agentOf(editor, "claude")
    const { deck, lead } = await started(ours)
    const shared = await ask(
      address.base,
      "POST",
      shareRoutes.share.path,
      { deck, email: editor.email, role: "can-edit" },
      owner.cookie,
    )
    expect(shared.json).toMatchObject({ ok: true })
    expect((await reads(theirs, deck, lead)).ok).toBe(true)
    await personTypes(deck, editor, lead, "Editor's words")
    expect((await reads(ours, deck, lead)).ok).toBe(true)

    refusedStale(await writes(theirs, deck, lead, "Their agent's words"), lead)
    expect(await words(deck, owner, lead)).toBe("Editor's words")
    const landed = await writes(ours, deck, lead, "Our agent's words")
    expect(landed.ok, landed.said).toBe(true)
    expect(await words(deck, editor, lead)).toBe("Our agent's words")
  })

  it("remembers the read across a server restart on the same database", async () => {
    const owner = await account()
    const agent = await agentOf(owner, "claude")
    const { deck, lead } = await started(agent)
    expect((await reads(agent, deck, lead)).ok).toBe(true)
    await stop()
    stop = await startAgents()
    await personTypes(deck, owner, lead, "Person's words")

    refusedStale(await writes(agent, deck, lead, "Agent's words"), lead)
    expect(await words(deck, owner, lead)).toBe("Person's words")
    expect((await reads(agent, deck, lead)).ok).toBe(true)
    await stop()
    stop = await startAgents()
    const landed = await writes(agent, deck, lead, "Agent's words")
    expect(landed.ok, landed.said).toBe(true)
    expect(await words(deck, owner, lead)).toBe("Agent's words")
  })

  it("refuses as stale a write the person's typing overtook while the agent's call ran", async () => {
    const owner = await account()
    const agent = await agentOf(owner, "claude")
    const { deck, lead } = await started(agent)
    expect((await reads(agent, deck, lead)).ok).toBe(true)
    const info = await postgresInfo()
    const holder = new Client({ connectionString: info.admin })
    const watcher = new Client({ connectionString: info.admin })
    await holder.connect()
    await watcher.connect()
    try {
      await holder.query("begin")
      await holder.query("lock table deck.doom_agent_read in access exclusive mode")
      const pending = writes(agent, deck, lead, "Agent's words")
      await expect
        .poll(
          async () =>
            (
              await watcher.query<{ held: number }>(
                `select count(*)::integer as held from pg_stat_activity
                 where wait_event_type = 'Lock' and query like '%from deck.doom_agent_read%' and pid <> pg_backend_pid()`,
              )
            ).rows[0]?.held,
          { timeout: 10_000 },
        )
        .toBe(1)
      await personTypes(deck, owner, lead, "Person's words")
      await holder.query("commit")
      const answer = await pending
      expect(answer.ok).toBe(false)
      expect(answer.body).toMatchObject({ ok: false, refusal: "stale" })
      expect(answer.text).toContain("The deck changed while the call ran")
      expect(await words(deck, owner, lead)).toBe("Person's words")
    } finally {
      await holder.query("rollback").catch(() => undefined)
      await holder.end()
      await watcher.end()
    }
  })

  it("undoes the agent's own run and leaves the person's text in place", async () => {
    const owner = await account()
    const agent = await agentOf(owner, "claude")
    const { deck, slide, lead } = await started(agent)
    const added = await agent.call("execute", {
      deck,
      script: `insert({ parent: "${slide}", kind: "text", text: "Added", box: { x: 160, y: 600, w: 800, h: 80 } })`,
    })
    expect(added.ok, added.said).toBe(true)
    await personTypes(deck, owner, lead, "Person's words")

    const undone = await agent.call("undo_run", { deck, runId: added.body.runId })
    expect(undone.body, undone.said).toMatchObject({ ok: true })
    const fold = await foldOf(deck, owner)
    expect(doom.propOf(fold.nodes.get(added.body.result as doom.NodeId), "parent") ?? null).toBeNull()
    expect(doom.propOf(fold.nodes.get(lead as doom.NodeId), "text")?.chars).toBe("Person's words")
  })
})
