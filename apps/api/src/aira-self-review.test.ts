import { randomUUID } from "node:crypto"
import { airaRoutes, countryHeader } from "@airdesign/catalog"
import { beforeAll, expect, it } from "vitest"
import { airaSystems } from "./aira/aira-systems.js"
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
  db = openPool(info.session, "aira-self-review-session")
  const decks = openPool(info.deck, "aira-self-review-deck")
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

it("tells an older tab its review is retired, a refusal it reads as failed, without calling the model or charging", async () => {
  const { email, cookie } = await signIn()
  const calls = replay.calls.length
  const answer = await ask(base, "POST", airaRoutes.turn.path, { deck, review, ask: askId }, cookie, {
    [countryHeader]: "VN",
  })
  expect(answer.status).toBe(410)
  expect(answer.json).toEqual({ ok: false, refusal: "retired" })
  expect(replay.calls.length).toBe(calls)
  const turns = await db.query("select outcome from session.aira_turn where email = $1", [email])
  expect(turns.rows).toEqual([])
})

it("asks Aira to judge a screenshot of every changed slide itself and keeps the plan optional", () => {
  const system = airaSystems.deck
  expect(system).toContain("screenshot every slide you changed")
  expect(system).toContain("Finish only when every changed slide is one you would hand over.")
  expect(system).toContain("airdesign_plan is optional")
  expect(system).toContain("look at each row's slide through the plan's check")
  expect(system).not.toContain("Check each slide right after building it")
})
