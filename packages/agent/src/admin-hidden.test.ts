import type { AdminAgentAsk } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { evalTemplates } from "./testing/eval-deck.js"
import { memoryDecks, started } from "./testing/memory-decks.js"

const overview = { people: 3, hidden: 1 }

function agent(admin: boolean) {
  const asked: AdminAgentAsk[] = []
  const host: DeckHost = {
    ...memoryDecks(started, new Map(), evalTemplates()),
    ...(admin
      ? {
          admin: async (ask: AdminAgentAsk) => {
            asked.push(ask)
            return ask.view === "person" && ask.email !== "ana@example.com" ? "not-found" : (overview as never)
          },
        }
      : {}),
  }
  let calls = 0
  const session: Session = { agent: "admin-test", mint: () => `minted${String(calls)}` }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(`airdesign_${name}`, args, session, host)
    return JSON.parse(JSON.stringify(answer)) as { ok: boolean; fields: Record<string, unknown> }
  }
  return { call, asked }
}

const renamed = (answer: unknown, from: string, to: string) => JSON.parse(JSON.stringify(answer).replaceAll(from, to))

describe("the admin operation", () => {
  it("answers an admin's agent from the host, with the team hidden unless asked", async () => {
    const { call, asked } = agent(true)
    const answer = await call("execute", {
      script: `[admin({ view: "overview" }), admin({ view: "person", email: "Ana@Example.com", hideTeam: false }), admin({ view: "storage" })]`,
    })
    expect(answer.fields.result).toEqual([overview, overview, overview])
    expect(asked).toEqual([
      { view: "overview", days: 7, hideTeam: true },
      { view: "person", email: "ana@example.com", hideTeam: false },
      { view: "storage", hideTeam: true },
    ])
  })

  it("refuses a person view with no email, an email outside it, and an email no one has", async () => {
    const { call } = agent(true)
    const missing = await call("execute", { script: `admin({ view: "person" })` })
    expect(missing.fields).toMatchObject({ ok: false, refusal: "field", field: "email", fault: "missing" })
    const stray = await call("execute", { script: `admin({ view: "people", email: "ana@example.com" })` })
    expect(stray.fields).toMatchObject({ ok: false, refusal: "field", field: "email", fault: "form" })
    const nobody = await call("execute", { script: `admin({ view: "person", email: "bo@example.com" })` })
    expect(nobody.fields).toMatchObject({ ok: false, refusal: "field", field: "email" })
  })

  it("reads Aira's view for the period it is asked for", async () => {
    const { call, asked } = agent(true)
    await call("execute", { script: `[admin({ view: "aira" }), admin({ view: "aira", days: 90, hideTeam: false })]` })
    expect(asked).toEqual([
      { view: "aira", days: 7, hideTeam: true },
      { view: "aira", days: 90, hideTeam: false },
    ])
  })

  it("compares the overview over the period it is asked for, and refuses a period or a view that has none", async () => {
    const { call, asked } = agent(true)
    await call("execute", { script: `[admin({ view: "overview", days: 90 }), admin({ view: "agents" })]` })
    expect(asked).toEqual([
      { view: "overview", days: 90, hideTeam: true },
      { view: "agents", days: 7, hideTeam: true },
    ])
    for (const script of [
      `admin({ view: "agents", days: 14 })`,
      `admin({ view: "overview", days: 14 })`,
      `admin({ view: "people", days: 7 })`,
    ])
      expect((await call("execute", { script })).fields).toMatchObject({ ok: false, refusal: "field", field: "days" })
    expect(asked).toHaveLength(2)
  })

  it.each([
    `admin({ view: "overview" })`,
    `admin({ view: "aira" })`,
    `admin({ view: "health" })`,
    `typeof admin`,
    `Object.keys(globalThis).includes("admin")`,
    `insert({ kind: "slide" })\nadmin({ view: "people" })`,
  ])("gives a non-admin's agent what a function that does not exist gives: %s", async (script) => {
    const { call } = agent(false)
    const hidden = await call("execute", { script })
    const never = await call("execute", { script: script.replaceAll("admin", "nimda") })
    expect(hidden).toEqual(renamed(never, "nimda", "admin"))
  })

  it("names the missing function as a ReferenceError, as for any name a script never had", async () => {
    const answer = await agent(false).call("execute", { script: `admin({ view: "overview" })` })
    expect(answer.fields).toMatchObject({ ok: false, refusal: "script", line: 1 })
    expect(String(answer.fields.note)).toMatch(/ReferenceError.*admin/)
  })

  it("tells an admin's agent of the admin skill in the app state, and every other agent what it always heard", async () => {
    const plain = await agent(false).call("get_app_state", {})
    const own = await agent(true).call("get_app_state", {})
    expect(plain.fields.note).toBe("No deck or page is open in AirDesign.")
    expect(own).toEqual({ ...plain, fields: { ...plain.fields, note: expect.stringContaining("`admin` skill") } })
    expect(String(own.fields.note).startsWith(`${String(plain.fields.note)}\n`)).toBe(true)
  })

  it("keeps the admin skill from a non-admin's agent and out of every list of skills", async () => {
    const plain = agent(false)
    const read = await plain.call("read_skill", { name: "admin" })
    const never = await plain.call("read_skill", { name: "nimda" })
    expect(read).toEqual(renamed(never, "nimda", "admin"))
    expect(read.fields.available).not.toContain("admin")
    const index = await plain.call("read_skill", {})
    expect(JSON.stringify(index)).not.toContain("`admin`")
    const own = await agent(true).call("read_skill", { name: "admin" })
    expect(own.fields).toMatchObject({ ok: true, name: "admin" })
    expect(String(own.fields.text)).toContain('admin({ view: "overview" })')
  })
})
