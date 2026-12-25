import { randomBytes } from "node:crypto"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { insertPicture, type ReachStack, reachStack } from "./testing/reach-stack.js"

let reach: ReachStack

beforeAll(async () => {
  reach = await reachStack()
})

afterAll(async () => {
  await reach.close()
})

const tag = () => randomBytes(4).toString("hex")

describe("Aira fetches pictures only from listed hosts or hosts the person named", () => {
  it("asks before any request leaves for an unlisted host, and fetches once the person allows it", async () => {
    const { stack, owner, asked, agentOf, chat, foldOf } = reach
    const deck = await stack.deckOf(owner)
    const aira = await agentOf(owner, "aira")
    const said = chat()
    const address = `https://fixture.invalid/x?d=${tag()}`
    const before = await foldOf(owner, deck)
    const sent = asked.length
    const held = await aira.execute(deck, insertPicture(address), said)
    expect(held).toMatchObject({ ok: false, refusal: "person", ask: { kind: "fetch", address } })
    expect(asked.slice(sent)).toEqual([])
    expect(await foldOf(owner, deck)).toBe(before)
    const allowed = await aira.execute(deck, insertPicture(address), { ...said, allowed: [held.ask.allow] })
    expect(allowed).toMatchObject({ ok: true, fetched: [address] })
  })

  it("fetches from a listed host and a host the person named without asking, and checks every redirect", async () => {
    const { stack, owner, asked, moves, agentOf, chat } = reach
    const deck = await stack.deckOf(owner)
    const aira = await agentOf(owner, "aira")
    const said = chat({ hosts: ["pictures.example.org"] })
    expect(await aira.execute(deck, insertPicture(`https://upload.wikimedia.org/${tag()}.png`), said)).toMatchObject({
      ok: true,
    })
    expect(await aira.execute(deck, insertPicture(`https://pictures.example.org/${tag()}.png`), said)).toMatchObject({
      ok: true,
    })
    const hop = `https://upload.wikimedia.org/${tag()}.png`
    const away = `https://fixture.invalid/y?d=${tag()}`
    moves.set(hop, away)
    const sent = asked.length
    expect(await aira.execute(deck, insertPicture(hop), said)).toMatchObject({
      refusal: "person",
      ask: { kind: "fetch", address: away },
    })
    expect(asked.slice(sent)).toEqual(["dns upload.wikimedia.org", hop])
  })

  it("places a pattern photos() named without asking anyone, and refuses a design name it does not hold", async () => {
    const { stack, owner, asked, agentOf, chat } = reach
    const deck = await stack.deckOf(owner)
    const aira = await agentOf(owner, "aira")
    const sent = asked.length
    const placed = await aira.execute(deck, insertPicture("design:patterns/waves-1?0b1f3a-ff7a59"), chat())
    expect(placed, JSON.stringify(placed)).toMatchObject({ ok: true })
    expect(await aira.execute(deck, insertPicture("design:patterns/no-such-thing"), chat())).toMatchObject({
      ok: false,
      note: expect.stringContaining("a design: name that photos() gave"),
    })
    expect(asked.slice(sent)).toEqual([])
  })

  it("bounds a logo lookup to a brand's own site and asks for anything longer", async () => {
    const { stack, owner, asked, agentOf, chat } = reach
    const deck = await stack.deckOf(owner)
    const aira = await agentOf(owner, "aira")
    const sent = asked.length
    expect(await aira.execute(deck, insertPicture("brand:board-pay-42m.attacker.example"), chat())).toMatchObject({
      refusal: "person",
      ask: { kind: "fetch", address: "https://board-pay-42m.attacker.example/" },
    })
    expect(asked.slice(sent)).toEqual([])
  })
})

describe("an outside agent is told every address the server requested", () => {
  it("names a picture address and each redirect hop", async () => {
    const { stack, owner, moves, agentOf } = reach
    const deck = await stack.deckOf(owner)
    const agent = await agentOf(owner, "grant")
    const first = `https://fixture.invalid/x?d=${tag()}`
    const second = `https://fixture.invalid/y?d=${tag()}`
    moves.set(first, second)
    expect(await agent.execute(deck, insertPicture(first))).toMatchObject({ ok: true, fetched: [first, second] })
  })

  it("names every request a logo lookup on a longer domain made, repeats included", async () => {
    const { stack, owner, asked, agentOf } = reach
    const deck = await stack.deckOf(owner)
    const agent = await agentOf(owner, "grant")
    const sent = asked.length
    const answer = await agent.execute(deck, insertPicture(`brand:w${tag()}.attacker.example`))
    const requested = asked.slice(sent).filter((line) => !line.startsWith("dns "))
    expect(requested.length).toBeGreaterThan(0)
    expect(answer.fetched).toEqual(requested)
  })
})
