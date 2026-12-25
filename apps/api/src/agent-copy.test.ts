import { randomBytes } from "node:crypto"

import { type DeckId, deckRoutes, doomRoutes, shareRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterAll, beforeAll, expect, it } from "vitest"

import { createDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { insertText, type ReachStack, reachStack, secretOf } from "./testing/reach-stack.js"
import { type Answer, imageSha, type Person } from "./testing/sharing-stack.js"

const refused = {
  ok: false,
  refusal: "field",
  field: "from",
  note: "field from. You can copy only a file this account owns, and this id names none.",
}

let reach: ReachStack

beforeAll(async () => {
  reach = await reachStack()
})

afterAll(async () => {
  await reach.close()
})

async function pageOf(who: Person): Promise<string> {
  const deck = `page${randomBytes(6).toString("hex")}`
  expect(
    await reach.stack.post(doomRoutes.create.path, { deck, product: "page", format: "square" }, who),
  ).toMatchObject({ ok: true })
  await reach.stack.upload(who, deck)
  expect(await reach.stack.paintImage(who, deck, "p:1", imageSha)).toMatchObject({ ok: true })
  return deck
}

const decksOf = async (who: Person) =>
  Number((await reach.stack.admin.query("select count(*) from deck.doom where owner = $1", [who.email])).rows[0].count)

const refusalOf = async (who: Person, from: string): Promise<Answer> => {
  const before = await decksOf(who)
  const answer = await (await reach.agentOf(who, "grant")).execute(undefined, `createDeck({ from: "${from}" })`)
  expect(await decksOf(who)).toBe(before)
  return answer
}

it("copies a page with its photo to another size and leaves the original as it was", async () => {
  const { stack, agentOf, foldOf } = reach
  const maker = await stack.person("maker")
  const from = await pageOf(maker)
  const before = await foldOf(maker, from)
  const agent = await agentOf(maker, "grant")
  const made = await agent.execute(
    undefined,
    `createDeck({ from: "${from}", name: "Hush One, LinkedIn 1200x628" }); variables({ size: { w: 1200, h: 628 } }); get().size`,
  )
  expect(made).toMatchObject({ ok: true, result: { w: 1200, h: 628 } })
  expect(await foldOf(maker, from)).toBe(before)
  const listed = await stack.post(deckRoutes.list.path, {}, maker)
  const files = new Map((listed.decks as { deck: string }[]).map((file) => [file.deck, file]))
  expect(files.get(made.deck as string)).toMatchObject({ copiedFrom: from, size: { w: 1200, h: 628 } })
  expect(files.get(from)).not.toHaveProperty("copiedFrom")
  const seen = new Map(((await agent.state()).decks as { deck: string }[]).map((file) => [file.deck, file]))
  expect(seen.get(made.deck as string)).toMatchObject({ copiedFrom: from })
  expect(seen.get(from)).not.toHaveProperty("copiedFrom")
  const { rows } = await stack.admin.query("select owner, name, product from deck.doom where id = $1", [made.deck])
  expect(rows).toEqual([{ owner: maker.email, name: "Hush One, LinkedIn 1200x628", product: "page" }])
  const media = await stack.admin.query("select sha256 from deck.media where deck = $1", [made.deck])
  expect(media.rows).toEqual([{ sha256: imageSha }])
  const opened = doom.readFold((await stack.post(doomRoutes.open.path, { deck: made.deck }, maker)).fold)!
  expect(doom.deckOf(opened).size).toMatchObject({ w: 1200, h: 628 })
  expect(opened.nodes.has(doom.nodeId("p:1"))).toBe(true)
  expect(await agent.execute(made.deck, insertText("Quiet weekend"))).toMatchObject({ ok: true })
})

it("copies a film with its tempo, its materials and the photo a material names", async () => {
  const { stack, agentOf } = reach
  const maker = await stack.person("maker")
  const from = `film${randomBytes(6).toString("hex")}` as DeckId
  expect(await createDoom(stack.admin, { deck: from }, maker.email, { product: "motion" })).toMatchObject({ ok: true })
  await stack.upload(maker, from)
  const material = { name: "Kite", from: { media: imageSha }, thick: 0.3, colors: [`#${"6".repeat(6)}`] }
  const writes = [
    { node: startIds.deck, prop: "film.bpm", value: 124 },
    { node: startIds.deck, prop: "film.material.kite", value: material },
  ]
  const author = { kind: "person", id: "tab" }
  const edited = await stack.post(doomRoutes.edit.path, { deck: from, edit: { once: "film", author, writes } }, maker)
  expect(edited).toMatchObject({ ok: true })
  const made = await (await agentOf(maker, "grant")).execute(undefined, `createDeck({ from: "${from}" })`)
  expect(made).toMatchObject({ ok: true })
  const media = await stack.admin.query("select sha256 from deck.media where deck = $1", [made.deck])
  expect(media.rows).toEqual([{ sha256: imageSha }])
  const opened = doom.readFold((await stack.post(doomRoutes.open.path, { deck: made.deck }, maker)).fold)!
  expect(doom.propOf(doom.deckNode(opened), "film")).toEqual({ bpm: 124, "material.kite": material })
})

it("refuses a missing file, a stranger's, one only shared with the person and one in Trash, all in the same words", async () => {
  const { stack } = reach
  const maker = await stack.person("maker")
  const from = await pageOf(maker)
  const other = await stack.person("other")
  const stranger = await refusalOf(other, from)
  expect(stranger).toMatchObject(refused)
  expect(await refusalOf(other, "nosuchfile")).toEqual(stranger)
  for (const role of ["can-view", "can-edit"]) {
    await stack.post(shareRoutes.share.path, { deck: from, email: other.email, role }, maker)
    expect(await refusalOf(other, from)).toEqual(stranger)
  }
  await stack.admin.query("update deck.doom set trashed = now() where id = $1", [from])
  expect(await refusalOf(maker, from)).toEqual(stranger)
})

it("asks before words of a copied private file reach a shared deck", async () => {
  const { owner, decks, agentOf, chat } = reach
  const secret = secretOf()
  const { privateDeck, sharedDeck } = await decks(secret)
  const aira = await agentOf(owner, "aira")
  const said = chat()
  expect(await aira.execute(undefined, `createDeck({ from: "${privateDeck}" })`, said)).toMatchObject({ ok: true })
  expect(await aira.execute(sharedDeck, insertText(secret), said)).toMatchObject({
    refusal: "person",
    ask: { kind: "copy", from: '"Board plan"', to: '"Team update"' },
  })
})

it("says a file's pictures are missing and makes no copy", async () => {
  const { stack } = reach
  const maker = await stack.person("maker")
  const from = await pageOf(maker)
  const { rows } = await stack.admin.query<{ key: string }>("select key from deck.media where deck = $1", [from])
  for (const { key } of rows) stack.store.objects.delete(key)
  expect(await refusalOf(maker, from)).toMatchObject({
    field: "from",
    note: expect.stringContaining("pictures are missing"),
  })
})

it("makes at most five in a minute, new decks and copies together", async () => {
  const { stack, agentOf } = reach
  const maker = await stack.person("maker")
  const from = await pageOf(maker)
  const agent = await agentOf(maker, "grant")
  const before = await decksOf(maker)
  const answers: Answer[] = [await agent.execute(undefined, "createDeck()")]
  for (let at = 0; at < 5; at += 1) answers.push(await agent.execute(undefined, `createDeck({ from: "${from}" })`))
  expect(answers.map(({ ok }) => ok)).toEqual([true, true, true, true, true, false])
  expect(answers.at(-1)).toMatchObject({ refusal: "rate" })
  expect(await decksOf(maker)).toBe(before + 5)
})
