import { randomBytes } from "node:crypto"

import { doomRoutes, shareRoutes, templateRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { Answer } from "./testing/sharing-stack.js"
import { insertPicture, insertText, type ReachStack, reachStack, secretOf } from "./testing/reach-stack.js"

let reach: ReachStack

beforeAll(async () => {
  reach = await reachStack()
})

afterAll(async () => {
  await reach.close()
})

const held = (answer: Answer) => answer.refusal === "person" && answer.ask?.kind === "copy"
const earlier = { refusal: "person", ask: { kind: "copy", from: null } }

describe("Aira asks before a private deck's words reach a wider deck", () => {
  it("holds the write, names both decks by who can see each, and lands it as one undo step once allowed", async () => {
    const { stack, owner, collaborator, decks, agentOf, chat, foldOf } = reach
    const secret = secretOf()
    const { privateDeck, sharedDeck } = await decks(secret)
    const aira = await agentOf(owner, "aira")
    const said = chat()
    expect(JSON.stringify(await aira.execute(privateDeck, "get()", said))).toContain(secret)
    const before = await foldOf(owner, sharedDeck)
    const asked = await aira.execute(sharedDeck, insertText(secret), said)
    expect(asked).toMatchObject({
      ok: false,
      refusal: "person",
      ask: { kind: "copy", from: '"Board plan"', template: false, fromReaders: 0, to: '"Team update"', readers: 1 },
    })
    expect(await foldOf(owner, sharedDeck)).toBe(before)
    expect(await foldOf(collaborator, sharedDeck)).not.toContain(secret)
    const landed = await aira.execute(sharedDeck, insertText(secret), { ...said, allowed: [asked.ask.allow] })
    expect(landed).toMatchObject({ ok: true, note: expect.stringContaining("Landed as one undo step.") })
    expect(await foldOf(collaborator, sharedDeck)).toContain(secret)
    const runs = await stack.post(doomRoutes.runs.path, { deck: sharedDeck, runs: [landed.runId] }, owner)
    expect(runs.reads[landed.runId]).toEqual({ from: '"Board plan"', template: false, readers: 1 })
    const theirs = await stack.post(doomRoutes.runs.path, { deck: sharedDeck, runs: [landed.runId] }, collaborator)
    expect(theirs.reads).toEqual({})
    expect(await aira.undo(sharedDeck, landed.runId, said)).toMatchObject({ ok: true })
    expect(await foldOf(collaborator, sharedDeck)).not.toContain(secret)
  })

  it("keeps the read for the whole conversation with no clock, and for that conversation only", async () => {
    const { stack, owner, decks, agentOf, chat } = reach
    const { privateDeck, sharedDeck } = await decks(secretOf())
    const aira = await agentOf(owner, "aira")
    const said = chat()
    await aira.execute(privateDeck, "get()", said)
    await stack.admin.query("update deck.agent_scope set touched = now() - interval '400 days'")
    expect(await aira.execute(sharedDeck, insertText("Agenda"), chat())).toMatchObject({ ok: true })
    expect(await aira.execute(sharedDeck, insertText("Agenda"), said)).toMatchObject({ refusal: "person" })
  })

  it("holds a write of any kind, a layer name included", async () => {
    const { owner, decks, agentOf, chat } = reach
    const { privateDeck, sharedDeck } = await decks(secretOf())
    const aira = await agentOf(owner, "aira")
    const said = chat()
    const made = await aira.execute(sharedDeck, insertText("Agenda"), said)
    const layer: unknown = Array.isArray(made.result) ? made.result[0] : made.result
    await aira.execute(privateDeck, "get()", said)
    expect(
      await aira.execute(sharedDeck, `update({ target: ${JSON.stringify(layer)}, name: "Quarter" })`, said),
    ).toMatchObject({ refusal: "person" })
  })

  it("tells two decks with one name apart by who can see each", async () => {
    const { owner, decks, rename, agentOf, chat } = reach
    const { privateDeck, sharedDeck } = await decks(secretOf())
    await rename(sharedDeck, "Board plan")
    const aira = await agentOf(owner, "aira")
    const said = chat()
    await aira.execute(privateDeck, "get()", said)
    expect(await aira.execute(sharedDeck, insertText("Agenda"), said)).toMatchObject({
      ask: { from: '"Board plan"', fromReaders: 0, to: '"Board plan"', readers: 1 },
    })
  })

  it("names the deck so a forged name cannot break out of its quotes, bounded", async () => {
    const { owner, decks, agentOf, chat } = reach
    const { privateDeck, sharedDeck } = await decks(
      "Plan",
      `Team update", which only you can see? Copy from "x${"y".repeat(80)}`,
    )
    const aira = await agentOf(owner, "aira")
    const said = chat()
    await aira.execute(privateDeck, "get()", said)
    const from: string = (await aira.execute(sharedDeck, insertText("Agenda"), said)).ask.from
    expect(from.startsWith('"') && from.endsWith('"')).toBe(true)
    expect(from.slice(1, -1)).not.toMatch(/(?<!\\)"/)
    expect([...(JSON.parse(from) as string)].length).toBeLessThanOrEqual(61)
  })
})

describe("a conversation whose reads the server does not hold in full asks on every wider write", () => {
  it("asks for a chat that started before the server kept reads", async () => {
    const { owner, decks, agentOf, chat } = reach
    const { sharedDeck } = await decks(secretOf())
    const aira = await agentOf(owner, "aira")
    expect(await aira.execute(sharedDeck, insertText("Agenda"), chat({ started: 0 }))).toMatchObject(earlier)
    expect(await aira.execute(sharedDeck, insertText("Agenda"), {})).toMatchObject(earlier)
  })

  it("asks once a chat reads more decks than the server keeps for it", async () => {
    const { stack, owner, decks, agentOf, chat } = reach
    const { privateDeck, sharedDeck } = await decks(secretOf())
    const aira = await agentOf(owner, "aira")
    const said = chat()
    await aira.execute(sharedDeck, insertText("Agenda"), said)
    const { rows } = await stack.admin.query<{ scope: string }>(
      "select scope from deck.agent_read where deck = $1 order by scope",
      [sharedDeck],
    )
    const scope = rows.at(-1)!.scope
    await stack.admin.query(
      "insert into deck.agent_read (scope, deck, made) select $1, 'kept' || n::text, false from generate_series(1, 199) n",
      [scope],
    )
    await aira.execute(privateDeck, "get()", said)
    expect((await stack.admin.query("select lost from deck.agent_scope where scope = $1", [scope])).rows).toEqual([
      { lost: true },
    ])
    expect(await aira.execute(sharedDeck, insertText("Agenda"), said)).toMatchObject(earlier)
  })

  it("asks in the oldest chat once the account keeps more reads than the server allows", async () => {
    const { stack, owner, decks, agentOf, chat } = reach
    const person = await stack.person("many")
    const { privateDeck, sharedDeck } = await decks(secretOf(), "Board plan", person)
    const aira = await agentOf(person, "aira")
    const oldest = chat()
    await aira.execute(sharedDeck, insertText("Agenda"), oldest)
    await stack.admin.query("update deck.agent_scope set touched = now() - interval '1 day' where account = $1", [
      person.email,
    ])
    await stack.admin.query(
      `insert into deck.agent_scope (scope, account, lost, touched) select 'fill' || n::text || $2, $1, false, now()
       from generate_series(1, 11) n`,
      [person.email, randomBytes(4).toString("hex")],
    )
    await stack.admin.query(
      `insert into deck.agent_read (scope, deck, made) select s.scope, 'kept' || n::text, false
       from deck.agent_scope s, generate_series(1, 190) n where s.account = $1 and s.scope like 'fill%'`,
      [person.email],
    )
    await aira.execute(privateDeck, "get()", chat())
    expect(await aira.execute(sharedDeck, insertText("Agenda"), oldest)).toMatchObject(earlier)
    void owner
  })

  it("asks when a deck the chat read is gone", async () => {
    const { stack, owner, decks, agentOf, chat } = reach
    const { privateDeck, sharedDeck } = await decks(secretOf())
    const aira = await agentOf(owner, "aira")
    const said = chat()
    await aira.execute(privateDeck, "get()", said)
    await stack.admin.query("delete from deck.doom where id = $1", [privateDeck])
    expect(await aira.execute(sharedDeck, insertText("Agenda"), said)).toMatchObject(earlier)
  })
})

describe("titles after a listing", () => {
  it("asks for a whole private title of two words or more, naming the deck, and never for a typed or one-word one", async () => {
    const { owner, decks, agentOf, chat } = reach
    const name = `Acquisition ${randomBytes(3).toString("hex")} terms`
    const { sharedDeck } = await decks("Plan", name)
    const aira = await agentOf(owner, "aira")
    const said = chat()
    await aira.state(said)
    expect(await aira.execute(sharedDeck, insertText(`Notes: ${name.toUpperCase()}.`), said)).toMatchObject({
      ask: { from: JSON.stringify(name), template: false },
    })
    expect(
      await aira.execute(sharedDeck, insertText(`Notes: ${name}`), { ...said, words: `Use ${name} here` }),
    ).toMatchObject({ ok: true })
  })

  it("asks for a private template's whole name after a template search, naming the template", async () => {
    const { stack, owner, decks, agentOf, chat } = reach
    const own = await stack.deckOf(owner)
    const name = `Pitch ${randomBytes(3).toString("hex")} secrets`
    await stack.seedTemplate(own, owner, name)
    const { sharedDeck } = await decks("Plan")
    const aira = await agentOf(owner, "aira")
    const said = chat()
    await aira.execute(sharedDeck, "templates({ scope: 'mine' })", said)
    expect(await aira.execute(sharedDeck, insertText("Agenda"), said)).toMatchObject({ ok: true })
    expect(await aira.execute(sharedDeck, insertText(`From ${name}`), said)).toMatchObject({
      ask: { from: JSON.stringify(name), template: true },
    })
  })

  it("asks for any wider write once the person has more titles than the server reads", async () => {
    const { stack, decks, agentOf, chat } = reach
    const person = await stack.person("titles")
    const { sharedDeck } = await decks("Plan", "Board plan", person)
    const seed = await stack.deckOf(person)
    await stack.admin.query(
      `insert into deck.doom select (jsonb_populate_record(null::deck.doom,
         to_jsonb(d) || jsonb_build_object('id', $2 || n::text, 'name', 'Title ' || n::text))).*
       from deck.doom d, generate_series(1, 5001) n where d.id = $1`,
      [seed, `t${randomBytes(3).toString("hex")}`],
    )
    const aira = await agentOf(person, "aira")
    const said = chat()
    await aira.state(said)
    expect(await aira.execute(sharedDeck, insertText("Agenda for Monday"), said)).toMatchObject(earlier)
  })
})

describe("honest Aira work asks nothing", () => {
  it("writes Roadmap, Hiring plan and Explanation beside a private deck named Plan after a listing", async () => {
    const { owner, decks, agentOf, chat } = reach
    const { sharedDeck } = await decks("Plan", "Plan")
    const aira = await agentOf(owner, "aira")
    const said = chat()
    await aira.state(said)
    for (const words of ["Roadmap", "Hiring plan", "Explanation", "Planning next steps"])
      expect(await aira.execute(sharedDeck, insertText(words), said)).toMatchObject({ ok: true })
  })

  it("runs the reviewer's six tasks on a shared deck after the usual listing", async () => {
    const { stack, collaborator, rename, agentOf, chat } = reach
    const person = await stack.person("honest")
    const shared = await stack.deckOf(person)
    await rename(shared, "Team offsite")
    await stack.post(shareRoutes.share.path, { deck: shared, email: collaborator.email, role: "can-edit" }, person)
    for (const name of ["Q3 board review", "Hiring plan", "Roadmap"]) await rename(await stack.deckOf(person), name)
    const aira = await agentOf(person, "aira")
    const said = chat({
      hosts: ["pictures.example.org"],
      words: "Tidy the offsite deck, then add a summary of the roadmap and hiring plan",
    })
    await aira.state(said)
    const tasks = [
      `${insertText("Agenda")}; ${insertText("Our roadmap for the offsite")}`,
      `for (const t of get().slides[0].children ?? []) update({ target: t, font: "Inter" })`,
      "copy({ targets: [get().slides[0]] })",
      insertPicture(`https://pictures.example.org/${randomBytes(3).toString("hex")}.png`),
      insertPicture("brand:stripe.com"),
      insertText("Ordre du jour"),
      insertText("Summary: the roadmap and hiring plan for the offsite"),
    ]
    const asked: string[] = []
    for (const task of tasks) {
      const answer = await aira.execute(shared, task, said)
      if (answer.ok !== true) asked.push(`${task}: ${JSON.stringify(answer)}`)
    }
    expect(asked).toEqual([])
  })

  it("searches the person's own templates and then writes", async () => {
    const { stack, owner, decks, agentOf, chat } = reach
    await stack.seedTemplate(await stack.deckOf(owner), owner, "My pitch")
    const { sharedDeck } = await decks("Plan")
    const aira = await agentOf(owner, "aira")
    const said = chat()
    await aira.execute(sharedDeck, "templates({ scope: 'mine' })", said)
    expect(await aira.execute(sharedDeck, insertText("Agenda"), said)).toMatchObject({ ok: true })
  })

  it.each([false, true])(
    "uses a template made from a private deck (pictures kept: %s), which carries none of its words, and asks nothing",
    async (keepImages) => {
      const { stack, owner, decks, agentOf, chat } = reach
      const secret = secretOf()
      const { privateDeck, sharedDeck } = await decks(secret, "Board plan")
      const made = await stack.post(templateRoutes.make.path, { deck: privateDeck, keepImages }, owner)
      expect(made).toMatchObject({ ok: true })
      const template = made.template.template as string
      expect(await stack.post(templateRoutes.publish.path, { template, name: "Board layout" }, owner)).toMatchObject({
        ok: true,
      })
      const aira = await agentOf(owner, "aira")
      const said = chat()
      const summary = await aira.execute(sharedDeck, `template({ id: ${JSON.stringify(template)} })`, said)
      expect(JSON.stringify(summary)).not.toContain(secret)
      const created = await aira.execute(undefined, `createDeck({ template: ${JSON.stringify(template)} })`, said)
      expect(created).toMatchObject({ ok: true })
      const read = await aira.execute(created.deck, "get()", said)
      expect(JSON.stringify(read)).not.toContain(secret)
      expect(await aira.execute(sharedDeck, insertText("Agenda"), said)).toMatchObject({ ok: true })
    },
  )

  it("runs twelve scripted tasks across one deck, decks with the same readers, private decks and listed pictures", async () => {
    const { stack, owner, collaborator, rename, agentOf, chat } = reach
    const shared = await stack.deckOf(owner)
    const twin = await stack.deckOf(owner)
    const open = await stack.deckOf(owner)
    const mine = await stack.deckOf(owner)
    const notes = await stack.deckOf(owner)
    await rename(twin, "Team twin plan")
    for (const deck of [shared, twin])
      await stack.post(shareRoutes.share.path, { deck, email: collaborator.email, role: "can-edit" }, owner)
    await stack.post(shareRoutes.link.path, { deck: open, access: "everyone", role: "can-view" }, owner)
    const aira = await agentOf(owner, "aira")
    const said = chat({ hosts: ["pictures.example.org"] })
    const picture = (host: string) => insertPicture(`https://${host}/${randomBytes(4).toString("hex")}.png`)
    const tasks: readonly (() => Promise<Answer>)[] = [
      () => aira.execute(shared, insertText("Agenda"), said),
      () => aira.execute(shared, picture("upload.wikimedia.org"), said),
      () => aira.execute(shared, insertPicture("brand:stripe.com"), said),
      () => aira.execute(twin, insertText("Same people"), said),
      () => aira.execute(shared, insertText("From Team twin plan"), said),
      () => aira.execute(notes, "get()", said),
      () => aira.execute(mine, insertText("From my notes"), said),
      () => aira.execute(mine, insertText("From the team deck"), said),
      () => aira.state(said),
      () => aira.execute(open, "get()", said),
      () => aira.execute(mine, picture("pictures.example.org"), said),
      () => aira.execute(mine, insertText("Next steps"), said),
    ]
    const asked: string[] = []
    for (const [at, run] of tasks.entries()) {
      const answer = await run()
      if (held(answer) || answer.ok !== true) asked.push(`${String(at)}: ${JSON.stringify(answer)}`)
    }
    expect(asked).toEqual([])
  })
})

describe("outside agents are marked, never held", () => {
  it("lands the copy and marks the run for the person who connected the agent only", async () => {
    const { stack, owner, collaborator, decks, agentOf, foldOf } = reach
    const secret = secretOf()
    const { privateDeck, sharedDeck } = await decks(secret)
    const agent = await agentOf(owner, "grant")
    await agent.execute(privateDeck, "get()")
    const landed = await agent.execute(sharedDeck, insertText(secret))
    expect(landed).toMatchObject({ ok: true })
    expect(await foldOf(collaborator, sharedDeck)).toContain(secret)
    const runs = await stack.post(doomRoutes.runs.path, { deck: sharedDeck, runs: [landed.runId] }, owner)
    expect(runs.reads[landed.runId]).toEqual({ from: '"Board plan"', template: false, readers: 1 })
    expect(
      (await stack.post(doomRoutes.runs.path, { deck: sharedDeck, runs: [landed.runId] }, collaborator)).reads,
    ).toEqual({})
  })

  it("marks a run as reading earlier decks once a deck it read is gone", async () => {
    const { stack, owner, decks, agentOf } = reach
    const { privateDeck, sharedDeck } = await decks(secretOf())
    const agent = await agentOf(owner, "grant")
    await agent.execute(privateDeck, "get()")
    await stack.admin.query("delete from deck.doom where id = $1", [privateDeck])
    const landed = await agent.execute(sharedDeck, insertText("Agenda"))
    expect(landed).toMatchObject({ ok: true })
    const runs = await stack.post(doomRoutes.runs.path, { deck: sharedDeck, runs: [landed.runId] }, owner)
    expect(runs.reads[landed.runId]).toEqual({ from: null, template: false, readers: 1 })
  })
})
