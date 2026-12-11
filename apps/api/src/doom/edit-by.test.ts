import { expect, it } from "vitest"

import { agentKey } from "../oauth/agent-key.js"
import { byAgent, byPerson, bySweep, proves } from "./edit-by.js"

const email = "owner@example.com"
const claude = agentKey("grant", "claude-grant")
const other = agentKey("grant", "other-grant")
const person = { kind: "person", id: "tab" }
const agent = (id: string, run = "run-1") => ({ kind: "agent", id, run })
const edit = (author: unknown, more: Record<string, unknown> = {}) => ({ once: "e", author, writes: [], ...more })

it("lets a page route land only a person's edit, whatever author the body names", () => {
  expect(proves(byPerson(email), edit(person))).toBe(true)
  for (const author of [agent(claude), { kind: "Person", id: "tab" }, "person", null, [person], undefined])
    expect(proves(byPerson(email), edit(author))).toBe(false)
})

it("lets the agent route land only its own agent's edit", () => {
  expect(proves(byAgent(email, claude), edit(agent(claude)))).toBe(true)
  expect(proves(byAgent(email, claude), edit(agent(other)))).toBe(false)
  expect(proves(byAgent(email, claude), edit(person))).toBe(false)
  expect(proves(byAgent(email, claude), edit(Object.create({ kind: "agent", id: claude })))).toBe(false)
})

it("lets the idle sweep land only an empty stop of the run it read", () => {
  const stop = { phase: "stop" }
  expect(proves(bySweep(email, "run-1"), edit(agent("any"), stop))).toBe(true)
  expect(proves(bySweep(email, "run-1"), edit(agent("any", "run-2"), stop))).toBe(false)
  expect(proves(bySweep(email, "run-1"), edit(agent("any")))).toBe(false)
  expect(proves(bySweep(email, "run-1"), edit(agent("any"), { phase: "start" }))).toBe(false)
  expect(proves(bySweep(email, "run-1"), edit(agent("any"), { ...stop, writes: [{ node: "a:1" }] }))).toBe(false)
  expect(proves(bySweep(email, "run-1"), edit(person, stop))).toBe(false)
})

it("trusts only a value one of its mints made, which nobody can change afterwards", () => {
  const minted = byPerson(email)
  expect(() => Object.assign(minted, { email: "other@example.com" })).toThrow(TypeError)
  expect(minted.email).toBe(email)
  const lies = [
    structuredClone(minted),
    Object.create(minted),
    { email, authors: () => true },
    new Proxy(byAgent(email, claude), {}),
  ] as never[]
  for (const lie of lies) {
    expect(proves(lie, edit(person))).toBe(false)
    expect(proves(lie, edit(agent(claude)))).toBe(false)
  }
})
