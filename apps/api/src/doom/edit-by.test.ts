import { expect, it } from "vitest"

import { agentKey } from "../oauth/agent-key.js"
import { byAgent, byPerson, bySweep } from "./edit-by.js"

const email = "owner@example.com"
const claude = agentKey("grant", "claude-grant")
const other = agentKey("grant", "other-grant")
const person = { kind: "person", id: "tab" }
const agent = (id: string, run = "run-1") => ({ kind: "agent", id, run })
const edit = (author: unknown, more: Record<string, unknown> = {}) => ({ once: "e", author, writes: [], ...more })

it("lets a page route land only a person's edit, whatever author the body names", () => {
  expect(byPerson(email).authors(edit(person))).toBe(true)
  for (const author of [agent(claude), { kind: "Person", id: "tab" }, "person", null, [person], undefined])
    expect(byPerson(email).authors(edit(author))).toBe(false)
})

it("lets the agent route land only its own agent's edit", () => {
  expect(byAgent(email, claude).authors(edit(agent(claude)))).toBe(true)
  expect(byAgent(email, claude).authors(edit(agent(other)))).toBe(false)
  expect(byAgent(email, claude).authors(edit(person))).toBe(false)
  expect(byAgent(email, claude).authors(edit(Object.create({ kind: "agent", id: claude })))).toBe(false)
})

it("lets the idle sweep land only an empty stop of the run it read", () => {
  const stop = { phase: "stop" }
  expect(bySweep(email, "run-1").authors(edit(agent("any"), stop))).toBe(true)
  expect(bySweep(email, "run-1").authors(edit(agent("any", "run-2"), stop))).toBe(false)
  expect(bySweep(email, "run-1").authors(edit(agent("any")))).toBe(false)
  expect(bySweep(email, "run-1").authors(edit(agent("any"), { phase: "start" }))).toBe(false)
  expect(bySweep(email, "run-1").authors(edit(agent("any"), { ...stop, writes: [{ node: "a:1" }] }))).toBe(false)
  expect(bySweep(email, "run-1").authors(edit(person, stop))).toBe(false)
})
