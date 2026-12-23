import type { AdminCreditAnswer, AdminCreditAsk } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { evalTemplates } from "./testing/eval-deck.js"
import { memoryDecks, started } from "./testing/memory-decks.js"

const given = { credits: 500, creditHistory: [] }

function agent(admin: boolean, answer: AdminCreditAnswer | "not-found" = { ok: true, ...given }) {
  const asked: AdminCreditAsk[] = []
  const host: DeckHost = {
    ...memoryDecks(started, new Map(), evalTemplates()),
    ...(admin
      ? {
          admin: async () => "not-found" as const,
          adminCredits: async (ask: AdminCreditAsk) => {
            asked.push(ask)
            return answer
          },
        }
      : {}),
  }
  const session: Session = { agent: "credits-test", mint: () => "minted" }
  const call = async (script: string, once: string) => {
    session.once = once
    const answered = await callTool("airdesign_execute", { script }, session, host)
    return JSON.parse(JSON.stringify(answered)) as { ok: boolean; fields: Record<string, unknown> }
  }
  return { call, asked }
}

describe("the credits operation", () => {
  it("adds and takes back for an admin's agent, keyed to the call so a retried call changes once", async () => {
    const { call, asked } = agent(true)
    const script = `[credits({ email: "Ana@Example.com", add: 500, note: "Thanks" }), credits({ email: "ana@example.com", takeBack: "12" })]`
    expect((await call(script, "first")).fields.result).toEqual([given, given])
    await call(script, "first")
    await call(script, "second")
    expect(asked.map((ask) => ask.once)).toEqual(["first-1", "first-2", "first-1", "first-2", "second-1", "second-2"])
    expect(asked.slice(0, 2)).toEqual([
      { email: "ana@example.com", cents: 500, note: "Thanks", once: "first-1" },
      { email: "ana@example.com", entry: "12", once: "first-2" },
    ])
  })

  it.each([
    [`credits({ email: "ana@example.com" })`, "add", "missing"],
    [`credits({ email: "ana@example.com", add: 10001 })`, "add", undefined],
    [`credits({ email: "ana@example.com", add: 1, takeBack: "3" })`, "add", "form"],
    [`credits({ email: "ana@example.com", takeBack: "3", note: "hi" })`, "note", "form"],
  ])("refuses a malformed ask before it reaches the host: %s", async (script, field, fault) => {
    const { call, asked } = agent(true)
    expect((await call(script, "bad")).fields).toMatchObject({
      ok: false,
      refusal: "field",
      field,
      ...(fault ? { fault } : {}),
    })
    expect(asked).toEqual([])
  })

  it("names what is wrong when the host refuses", async () => {
    const spent = await agent(true, { ok: false, refusal: "spent" }).call(
      `credits({ email: "ana@example.com", takeBack: "3" })`,
      "s",
    )
    expect(spent.fields).toMatchObject({ ok: false, refusal: "field", field: "takeBack" })
    expect(String(spent.fields.note)).toContain("spent")
    const nobody = await agent(true, "not-found").call(`credits({ email: "bo@example.com", add: 5 })`, "n")
    expect(nobody.fields).toMatchObject({ ok: false, refusal: "field", field: "email" })
  })

  it.each([`credits({ email: "ana@example.com", add: 5 })`, `typeof credits`])(
    "gives a non-admin's agent what a function that does not exist gives: %s",
    async (script) => {
      const { call } = agent(false)
      const hidden = await call(script, "h")
      const never = await call(script.replaceAll("credits", "stiderc"), "h")
      expect(hidden).toEqual(JSON.parse(JSON.stringify(never).replaceAll("stiderc", "credits")))
    },
  )
})
