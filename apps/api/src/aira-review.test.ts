import { randomUUID } from "node:crypto"
import { airaRoutes, countryHeader } from "@airdesign/catalog"
import { beforeAll, expect, it } from "vitest"
import { airaMaxTokens } from "./aira/aira.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"
import { Replay } from "./testing/aira-replay.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"

const deck = "airadeck"
const askId = "review-ask"
const review = {
  brief: { audience: "Board", answer: "Growth is on plan", style: "Quiet" },
  rows: [{ key: "s1", title: "Revenue is on plan" }],
  batches: [
    {
      keys: ["s1"],
      image: { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "/9j/4AAQSkZJRgABAQ==" } },
    },
  ],
}

const mails: Mail[] = []
const replay = new Replay()
let base = ""
let db: Sql

beforeAll(async () => {
  const info = await postgresInfo()
  db = openPool(info.session, "aira-review-session")
  const decks = openPool(info.deck, "aira-review-deck")
  const listen = new DeckListen(info.listen)
  const served = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session: db,
    deck: decks,
    listen,
    send: async (mail) => {
      mails.push(mail)
    },
    aira: {
      on: true,
      key: "test-key-not-real",
      secret: "test-user-secret-not-real-0123456789abcdef",
      transport: replay.transport,
      log: () => {},
    },
  })
  base = served.base
  return async () => {
    await served.close()
    await listen.close()
    await db.end()
    await decks.end()
  }
})

async function signIn() {
  const email = `review-${randomUUID()}@example.com`
  return { email, cookie: await signInByCode(base, mails, email) }
}

function reviewTurn(cookie: string) {
  return ask(base, "POST", airaRoutes.turn.path, { deck, review, ask: askId }, cookie, { [countryHeader]: "VN" })
}

async function charged(email: string, spent: number, outcome: string) {
  const ledger = await db.query("select spent, hold, turn from session.aira_ledger where email = $1", [email])
  expect(ledger.rows).toEqual([{ spent: String(spent), hold: "0", turn: null }])
  const turns = await db.query("select outcome, charged from session.aira_turn where email = $1", [email])
  expect(turns.rows).toEqual([{ outcome, charged: String(spent) }])
}

it("opens a fresh high-effort review turn and charges the reported usage", async () => {
  const { email, cookie } = await signIn()
  replay.play({ name: "turn.sse" })
  const answer = await reviewTurn(cookie)
  expect(answer.status).toBe(200)
  const model = replay.calls.at(-1)?.call
  expect(model).toMatchObject({ output_config: { effort: "high" }, tools: [] })
  expect(model?.system).toContain("focal point")
  expect(model?.system).toContain("# Action title")
  expect(model?.system).toContain("# Title length")
  expect(model?.messages).toEqual([
    {
      role: "user",
      content: [
        { type: "text", text: JSON.stringify({ brief: review.brief, rows: review.rows }) },
        { type: "text", text: JSON.stringify({ keys: ["s1"] }) },
        review.batches[0]?.image,
      ],
    },
  ])
  await charged(email, 1_904_000, "settled")
})

it("stops a review by the exchange ask and charges the stopped call once", async () => {
  const { email, cookie } = await signIn()
  replay.play({ name: "turn.sse", holdAfter: 3 })
  const reached = replay.hold()
  const pending = reviewTurn(cookie)
  const stop = () => ask(base, "POST", airaRoutes.stop.path, { ask: askId }, cookie)
  try {
    expect(await Promise.race([reached.then(() => "opened"), pending.then(({ status }) => status)])).toBe("opened")
    expect((await stop()).status).toBe(200)
    expect(replay.calls.at(-1)?.signal.aborted).toBe(true)
    expect((await pending).text).toContain('"refusal":"dropped"')
    expect((await stop()).status).toBe(200)
    const spent = 412 * 2_000 + airaMaxTokens * 10_000 + 200 * 2_500 + 100 * 100
    await charged(email, spent, "dropped")
  } finally {
    replay.release()
  }
})
