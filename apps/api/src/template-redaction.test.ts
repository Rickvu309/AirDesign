import { randomBytes } from "node:crypto"

import * as doom from "@airdesign/doom"
import { type CorpusDeck, foldToJson, privacyCorpus } from "@airdesign/doom/testing"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { JsonAsk, JsonCall } from "./aira/anthropic-transport.js"
import { redactTemplate, type RedactionHost } from "./aira/template-redaction.js"
import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"

type Shaped = { readonly id: string; readonly paragraphs?: readonly (readonly string[])[]; readonly name?: string }
type Asked = { readonly texts: readonly Shaped[]; readonly names: readonly Shaped[] }

const options = { keepImages: false, once: "template", author: { kind: "person" as const, id: "template" } }
let db: ReturnType<typeof openPool>
async function account(): Promise<string> {
  const email = `redact-${randomBytes(6).toString("hex")}@example.com`
  await db.query("insert into session.account (email) values ($1)", [email])
  return email
}

beforeAll(async () => {
  db = openPool((await postgresInfo()).session, "template-redaction")
}, 60_000)

afterAll(async () => {
  await db.end()
})

const isDeckCall = (call: JsonCall): boolean => "slideOutline" in (call.schema.properties as object)

const lookalike = (part: string): string =>
  part
    .replace(/\p{Nd}/gu, (digit) => String((Number(digit) + 3) % 10))
    .replace(/[\p{L}\p{M}]/gu, (letter) => (letter === letter.toLowerCase() ? "x" : "X"))

function model(content: (asked: Asked) => unknown, deck: (slides: number) => unknown): JsonAsk & { calls: number } {
  const ask = async (call: JsonCall) => {
    ask.calls += 1
    const asked = JSON.parse(call.user) as Asked & { readonly slides?: readonly string[] }
    return isDeckCall(call) ? deck(asked.slides?.length ?? 0) : content(asked)
  }
  ask.calls = 0
  return ask
}

const followRules = (asked: Asked) => ({
  texts: asked.texts.map(({ id, paragraphs }) => ({
    id,
    paragraphs: paragraphs!.map((parts) => parts.map(lookalike)),
  })),
  names: asked.names.map(({ id }) => ({ id, name: "Placeholder layer" })),
  sensitive: [],
})

const following = model(followRules, (slides) => ({
  name: "Company update",
  tags: ["fundraising", "Halvorsen pitch", "metrics"],
  slideOutline: Array.from({ length: slides }, (_, at) => `Slide job ${String.fromCharCode(97 + at)}`),
  sensitive: [],
}))

const echoing = model(
  (asked) => ({
    texts: asked.texts.map(({ id, paragraphs }) => ({ id, paragraphs })),
    names: asked.names.map(({ id, name }) => ({ id, name })),
    sensitive: [],
  }),
  () => ({
    name: "Halvorsen Robotics Series B",
    tags: ["halvorsen", "18.4"],
    slideOutline: ["Halvorsen cover"],
    sensitive: [],
  }),
)

const host = (ask: JsonAsk | undefined, extra: Partial<RedactionHost> = {}): RedactionHost => ({
  db,
  now: () => Date.now(),
  model: ask === undefined ? undefined : { ask, key: "test-key-not-real" },
  ...extra,
})

function leaked(deck: CorpusDeck, redaction: Awaited<ReturnType<typeof redactTemplate>>): readonly string[] {
  const raw = JSON.stringify([
    foldToJson(redaction.doom),
    redaction.writes,
    redaction.name,
    redaction.tags,
    redaction.slideOutline,
  ]).toLowerCase()
  return [...deck.secrets, ...deck.assets].filter((secret) => raw.includes(secret.toLowerCase()))
}

describe("redacting a deck into a template", () => {
  for (const [label, ask] of [
    ["a model that follows the rules", following],
    ["a model that echoes the deck", echoing],
    ["no model", undefined],
  ] as const)
    for (const deck of privacyCorpus)
      it(`stores nothing confidential from ${deck.name} with ${label}`, async () => {
        const redaction = await redactTemplate(host(ask), await account(), deck.doom, options)
        expect(leaked(deck, redaction)).toEqual([])
        expect(redaction.description).toBe("")
        expect(redaction.doom.rev).toBe(1)
      })

  it("keeps the model's placeholders, clean tags and outline, and drops a tag that names the client", async () => {
    const deck = privacyCorpus[0]!
    const redaction = await redactTemplate(host(following), await account(), deck.doom, options)
    expect(redaction.placeholders).toBe("model")
    expect(redaction.name).toBe("Company update")
    expect(redaction.tags).toEqual(["fundraising", "metrics"])
    expect(redaction.slideOutline).toEqual(["Slide job a", "Slide job b"])
  })

  it("falls back to placeholder words and a layer outline when the model echoes the deck", async () => {
    const deck = privacyCorpus[0]!
    const redaction = await redactTemplate(host(echoing), await account(), deck.doom, options)
    expect(redaction.name).toBe(doom.untitledTemplate)
    expect(redaction.tags).toEqual([])
    expect(redaction.slideOutline).toEqual(["Title and 1 text", "Title and 4 texts"])
  })

  it("falls back without a wait when the model fails or runs past its time box", async () => {
    const deck = privacyCorpus[1]!
    const failing: JsonAsk = async () => {
      throw new Error("overloaded")
    }
    const stalled: JsonAsk = (_call, _key, signal) =>
      new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error)))
    for (const ask of [failing, stalled]) {
      const started = performance.now()
      const redaction = await redactTemplate(host(ask, { timeBox: 50 }), await account(), deck.doom, options)
      expect(performance.now() - started).toBeLessThan(1_000)
      expect(redaction.placeholders).toBe("fallback")
      expect(leaked(deck, redaction)).toEqual([])
      expect(redaction.slideOutline).toEqual(["Title, 1 text and 2 pictures", "Title and 1 picture"])
    }
  })

  it("asks the model for at most ten templates an hour per account, then uses placeholder words", async () => {
    const counted = model(followRules, () => ({ name: "", tags: [], slideOutline: [], sensitive: [] }))
    const one = await account()
    const deck = privacyCorpus[2]!
    const answers = []
    for (let made = 0; made < 11; made += 1) answers.push(await redactTemplate(host(counted), one, deck.doom, options))
    expect(answers.slice(0, 10).every((answer) => answer.placeholders === "model")).toBe(true)
    expect(answers[10]!.placeholders).toBe("fallback")
    expect(counted.calls).toBe(20)
  })

  it("redacts every corpus deck within a warm p95 under six seconds", async () => {
    const times: number[] = []
    for (let round = 0; round < 5; round += 1)
      for (const deck of privacyCorpus)
        for (const ask of [following, undefined]) {
          const started = performance.now()
          await redactTemplate(host(ask), await account(), deck.doom, options)
          times.push(performance.now() - started)
        }
    const sorted = times.toSorted((left, right) => left - right)
    const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1]!
    console.log(
      `template redaction warm p95 ${p95.toFixed(1)} ms, max ${sorted.at(-1)!.toFixed(1)} ms over ${String(times.length)} runs`,
    )
    expect(p95).toBeLessThan(6_000)
  })
})
