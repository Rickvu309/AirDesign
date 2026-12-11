import { randomBytes } from "node:crypto"

import { shareRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { insertText, type ReachStack, reachStack } from "./testing/reach-stack.js"

let reach: ReachStack

beforeAll(async () => {
  reach = await reachStack()
})

afterAll(async () => {
  await reach.close()
})

describe("a private title the target deck's readers already see", () => {
  it("asks nothing when the target deck's own name carries it", async () => {
    const { stack, collaborator, rename, agentOf, chat } = reach
    const person = await stack.person("seen")
    const cases = [
      ["Sales kickoff 2027", "Sales kickoff 2027 team", "Sales kickoff 2027"],
      ["Project plan", "Project plan, team edition", "Project plan"],
      ["Q4 Review", "Q4 review of pipeline", "Q4 review of pipeline"],
      ["Weekly update", "Weekly update cadence", "Weekly update cadence"],
    ] as const
    const targets: string[] = []
    for (const [title, name] of cases) {
      await rename(await stack.deckOf(person), title)
      const target = await stack.deckOf(person)
      await rename(target, name)
      await stack.post(shareRoutes.share.path, { deck: target, email: collaborator.email, role: "can-edit" }, person)
      targets.push(target)
    }
    const aira = await agentOf(person, "aira")
    const said = chat({ words: "Polish the title slides and add an agenda" })
    await aira.state(said)
    const asked: string[] = []
    for (const [at, [, , words]] of cases.entries()) {
      const answer = await aira.execute(targets[at], insertText(words), said)
      if (answer.ok !== true) asked.push(`${words}: ${JSON.stringify(answer)}`)
    }
    expect(asked).toEqual([])
  })

  it("still asks when only text in the deck carries it, since stored text records no account", async () => {
    const { stack, owner, collaborator, decks, agentOf, chat } = reach
    const name = `Acquisition ${randomBytes(3).toString("hex")} terms`
    const { sharedDeck } = await decks("Plan", name)
    const guesses = ["Acquisition 000000 terms", name, "Acquisition ffffff terms"].join(", ")
    expect(await stack.retitle(collaborator, sharedDeck, guesses)).toMatchObject({ ok: true })
    const aira = await agentOf(owner, "aira")
    const said = chat()
    await aira.state(said)
    expect(await aira.execute(sharedDeck, insertText(name), said)).toMatchObject({
      ask: { from: JSON.stringify(name) },
    })
    expect(await stack.retitle(owner, sharedDeck, name)).toMatchObject({ ok: true })
    expect(await aira.execute(sharedDeck, insertText(name), said)).toMatchObject({
      ask: { from: JSON.stringify(name) },
    })
  })

  it("asks when the name holds the title anywhere but its start, or with more than two words after it", async () => {
    const { stack, collaborator, rename, agentOf, chat } = reach
    const person = await stack.person("guesses")
    const tag = randomBytes(3).toString("hex")
    const titles = [`Layoff list ${tag}`, `Acquisition ${tag} terms`, `Board pay ${tag}`]
    const names = [
      `Notes ${titles.join(", ")}, ${Array.from({ length: 40 }, (_, at) => `Guess ${tag} ${String(at)}`).join(", ")}`,
      `Team ${titles[1]!}`,
      `${titles[2]!} one two three`,
    ]
    for (const title of titles) await rename(await stack.deckOf(person), title)
    const targets: string[] = []
    for (const name of names) {
      const target = await stack.deckOf(person)
      await rename(target, name)
      await stack.post(shareRoutes.share.path, { deck: target, email: collaborator.email, role: "can-edit" }, person)
      targets.push(target)
    }
    const aira = await agentOf(person, "aira")
    const said = chat()
    await aira.state(said)
    const landed: string[] = []
    for (const title of titles)
      if ((await aira.execute(targets[0], insertText(title), said)).ok === true) landed.push(title)
    for (const [at, title] of [titles[1]!, titles[2]!].entries())
      if ((await aira.execute(targets[at + 1], insertText(title), said)).ok === true) landed.push(title)
    expect(landed).toEqual([])
  })
})

describe("one question for a write that copies from many decks", () => {
  it("names three decks and counts the rest in one card, and one yes lands the write", async () => {
    const { stack, collaborator, rename, agentOf, chat } = reach
    const person = await stack.person("many-sources")
    const shared = await stack.deckOf(person)
    await rename(shared, "Team update")
    await stack.post(shareRoutes.share.path, { deck: shared, email: collaborator.email, role: "can-edit" }, person)
    const aira = await agentOf(person, "aira")
    const said = chat()
    const names = ["Board plan", "Pay review", "Q4 numbers", "Hiring", "Board plan"]
    for (const name of names) {
      const deck = await stack.deckOf(person)
      await rename(deck, name)
      await aira.execute(deck, "get()", said)
    }
    const asked = await aira.execute(shared, insertText("Summary"), said)
    expect(asked).toMatchObject({
      refusal: "person",
      ask: { kind: "copy", to: '"Team update"', readers: 1, more: 2 },
    })
    expect(asked.ask.also).toHaveLength(2)
    const shown = [asked.ask.from, ...asked.ask.also.map((source: { from: string }) => source.from)]
    expect(shown.every((from: string) => names.map((each) => JSON.stringify(each)).includes(from))).toBe(true)
    expect(await aira.execute(shared, insertText("Summary"), { ...said, allowed: [asked.ask.allow] })).toMatchObject({
      refusal: "person",
    })
    expect(await aira.execute(shared, insertText("Summary"), { ...said, allowed: [asked.ask.allowAll] })).toMatchObject(
      { ok: true },
    )
  })

  it("counts only the decks one yes allows when their list is longer than an allowance holds", async () => {
    const { stack, collaborator, agentOf, chat } = reach
    const person = await stack.person("many-many")
    const shared = await stack.deckOf(person)
    await stack.post(shareRoutes.share.path, { deck: shared, email: collaborator.email, role: "can-edit" }, person)
    const aira = await agentOf(person, "aira")
    const said = chat()
    const seed = await stack.deckOf(person)
    await aira.execute(seed, "get()", said)
    const copies = 150
    await stack.admin.query(
      `insert into deck.doom select (jsonb_populate_record(null::deck.doom, to_jsonb(d) || jsonb_build_object('id', $1 || lpad(n::text, 4, '0')))).* from deck.doom d, generate_series(1, $2) n where d.id = $1`,
      [seed, copies],
    )
    await stack.admin.query(
      `insert into deck.agent_read (scope, deck, made) select r.scope, $1 || lpad(n::text, 4, '0'), false from deck.agent_read r, generate_series(1, $2) n where r.deck = $1`,
      [seed, copies],
    )
    let allowed: string[] = []
    let counted = 0
    for (let card = 0; card < 3; card += 1) {
      const asked = await aira.execute(shared, insertText("Summary"), { ...said, allowed })
      if (asked.ok === true) break
      expect(asked.ask.allowAll.length).toBeLessThanOrEqual(2_100)
      expect(1 + asked.ask.also.length + asked.ask.more).toBe(asked.ask.allowAll.split(":")[1].split(",").length)
      counted += 1 + asked.ask.also.length + asked.ask.more
      allowed = [...allowed, asked.ask.allowAll]
    }
    expect(counted).toBe(copies + 1)
    expect(await aira.execute(shared, insertText("Summary"), { ...said, allowed })).toMatchObject({ ok: true })
  })

  it("never lets one deck's yes or a forged list reach a deck the person was not asked about", async () => {
    const { stack, collaborator, agentOf, chat } = reach
    const person = await stack.person("forged-list")
    const shared = await stack.deckOf(person)
    const other = await stack.deckOf(person)
    await stack.post(shareRoutes.share.path, { deck: shared, email: collaborator.email, role: "can-edit" }, person)
    const aira = await agentOf(person, "aira")
    const said = chat()
    const first = await stack.deckOf(person)
    await aira.execute(first, "get()", said)
    const once = await aira.execute(shared, insertText("Summary"), said)
    const second = await stack.deckOf(person)
    await aira.execute(second, "get()", said)
    for (const allowed of [
      [once.ask.allowAll],
      [`copy:${first},*:${shared}`],
      [`copy:${first},${second}:${other}`],
      [`copy:${first}:${shared}:${second}`],
    ])
      expect(await aira.execute(shared, insertText("Summary"), { ...said, allowed })).toMatchObject({
        refusal: "person",
        ask: { from: expect.any(String), more: 0 },
      })
  })
})
