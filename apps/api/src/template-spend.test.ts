import { randomBytes } from "node:crypto"

import * as doom from "@airdesign/doom"
import { privacyCorpus, seededDraw } from "@airdesign/doom/testing"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { JsonAsk, JsonCall } from "./aira/anthropic-transport.js"
import { redactTemplate, type RedactionHost, type TemplateRedaction } from "./aira/template-redaction.js"
import { postgresInfo } from "./testing/harness.js"
import { readUsage } from "./usage/aira-ledger.js"
import { openPool } from "./index.js"

const options = { keepImages: false, once: "template", author: { kind: "person" as const, id: "template" } }
let db: ReturnType<typeof openPool>
async function account(): Promise<string> {
  const email = `spend-${randomBytes(6).toString("hex")}@example.com`
  await db.query("insert into session.account (email) values ($1)", [email])
  return email
}

beforeAll(async () => {
  db = openPool((await postgresInfo()).session, "template-spend")
}, 60_000)

afterAll(async () => {
  await db.end()
})

const reported = { input: 1_000, output: 200, write5m: 0, write1h: 0, read: 0 }
const answering: JsonAsk = async () => ({ answer: undefined, usage: reported })

const host = (ask: JsonAsk, extra: Partial<RedactionHost> = {}): RedactionHost => ({
  db,
  now: () => Date.now(),
  model: { ask, key: "test-key-not-real" },
  draw: seededDraw(7),
  ...extra,
})

async function redacted(...args: Parameters<typeof redactTemplate>): Promise<TemplateRedaction> {
  const made = await redactTemplate(...args)
  if (made === "limit" || "refusal" in made) throw new Error(JSON.stringify(made))
  return made
}

const heldOf = (asked: readonly JsonCall[]): number =>
  asked.reduce(
    (total, call) =>
      total +
      (doom.bytesOf(call.system) + doom.bytesOf(call.user) + doom.bytesOf(JSON.stringify(call.schema))) * 125 +
      call.max_tokens * 500,
    0,
  )

describe("the model spend of making a template", () => {
  const counting = () => {
    const asked: JsonCall[] = []
    const ask: JsonAsk = async (call, key, signal) => {
      asked.push(call)
      return answering(call, key, signal)
    }
    return { ask, asked }
  }
  const tight = (limits: { readonly allowance: number; readonly ceiling?: number }) => ({
    countries: false,
    ...limits,
  })

  it("charges each Haiku ask what the model reported at Haiku's prices, within what it held", async () => {
    const one = await account()
    const model = counting()
    const at = Date.now()
    for (let made = 0; made < 10; made += 1)
      await redacted(host(model.ask, { now: () => at }), one, privacyCorpus[made % 2]!.doom, options)
    const held = heldOf(model.asked)
    const used = (await readUsage(db, one, at)).used * 1e9
    expect(model.asked.length).toBeGreaterThanOrEqual(20)
    expect(model.asked.every((call) => call.model === "claude-haiku-5-5")).toBe(true)
    expect(used).toBeCloseTo(model.asked.length * (reported.input * 100 + reported.output * 500), 0)
    expect(used).toBeLessThanOrEqual(held)
    expect((await readUsage(db, await account(), at)).used).toBe(0)
  })

  it("charges an ask that never answers everything it held", async () => {
    const one = await account()
    const at = Date.now()
    const asked: JsonCall[] = []
    const stalled: JsonAsk = (call, _key, signal) => {
      asked.push(call)
      return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error)))
    }
    await redacted(host(stalled, { now: () => at, timeBox: 50 }), one, privacyCorpus[1]!.doom, options)
    const held = heldOf(asked)
    expect((await readUsage(db, one, at)).used * 1e9).toBeCloseTo(held, 0)
  })

  it("makes nothing and asks the model nothing past this week's allowance, and says when it resets", async () => {
    const model = counting()
    const at = Date.UTC(2026, 11, 10, 6)
    const answer = await redactTemplate(
      {
        ...host(model.ask, { now: () => at }),
        model: { ask: model.ask, key: "test-key-not-real", limits: tight({ allowance: 1 }) },
      },
      await account(),
      privacyCorpus[0]!.doom,
      options,
    )
    expect(answer).toEqual({ refusal: "allowance", resets: "2026-12-14T00:00:00.000Z" })
    expect(model.asked).toEqual([])
  })

  it("makes nothing and asks the model nothing past the shared ceiling", async () => {
    const model = counting()
    const answer = await redactTemplate(
      {
        ...host(model.ask),
        model: { ask: model.ask, key: "test-key-not-real", limits: tight({ allowance: 4e9, ceiling: 1 }) },
      },
      await account(),
      privacyCorpus[0]!.doom,
      options,
    )
    expect(answer).toMatchObject({ refusal: "allowance" })
    expect(model.asked).toEqual([])
  })

  it("makes one template at a time per account, and lets another account make one meanwhile", async () => {
    let open = 0
    let most = 0
    let together = 0
    const held: (() => void)[] = []
    const gated: JsonAsk = async (call, key, signal) => {
      open += 1
      most = Math.max(most, open)
      if (together === 0) await new Promise((resolve) => setTimeout(resolve, 50))
      else if (open < together) await new Promise<void>((resolve) => held.push(resolve))
      else for (const release of held.splice(0)) release()
      open -= 1
      return answering(call, key, signal)
    }
    const deck = privacyCorpus[1]!.doom
    const asksEach = 2
    const one = await account()
    await Promise.all([1, 2, 3].map(() => redacted(host(gated), one, deck, options)))
    expect(most).toBe(asksEach)
    most = 0
    together = 2 * asksEach
    await Promise.all([await account(), await account()].map((each) => redacted(host(gated), each, deck, options)))
    expect(most).toBe(2 * asksEach)
  })
})
