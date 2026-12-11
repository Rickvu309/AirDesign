import { randomBytes } from "node:crypto"

import { afterAll, beforeAll, expect, it } from "vitest"

import { audienceSql, reachCaps, targetNameSql } from "./doom/agent-reach.js"
import { type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack()
})

afterAll(async () => {
  await stack.close()
})

type PlanNode = {
  readonly "Actual Rows": number
  readonly "Actual Loops": number
  readonly "Rows Removed by Filter"?: number
  readonly "Rows Removed by Index Recheck"?: number
  readonly Plans?: readonly PlanNode[]
}

const rowsTouched = (node: PlanNode): number =>
  (node["Actual Rows"] + (node["Rows Removed by Filter"] ?? 0) + (node["Rows Removed by Index Recheck"] ?? 0)) *
    node["Actual Loops"] +
  (node.Plans ?? []).reduce((sum, each) => sum + rowsTouched(each), 0)

it("checks the largest audience the caps allow in one pass that grows with sources times readers, not their square", async () => {
  const person = await stack.person("plan")
  const seed = await stack.deckOf(person)
  const target = await stack.deckOf(person)
  const prefix = `q${randomBytes(3).toString("hex")}`
  const reads = reachCaps.readsPerChat
  const titles = reachCaps.matched
  const people = 100
  const sources = reads + titles
  await stack.admin.query(
    `insert into deck.doom select (jsonb_populate_record(null::deck.doom, to_jsonb(d) || jsonb_build_object('id', $2 || n::text))).*
     from deck.doom d, generate_series(1, $3) n where d.id = $1`,
    [seed, prefix, sources],
  )
  const decks = [target, ...Array.from({ length: sources }, (_, at) => `${prefix}${String(at + 1)}`)]
  await stack.admin.query(
    `insert into deck.deck_share (deck_id, email, role)
     select d, 'r' || k::text || '@example.com', 'can-view' from unnest($1::text[]) d, generate_series(1, $2) k`,
    [decks, people],
  )
  await stack.admin.query(
    `insert into deck.template (id, deck, owner, author_name, author_handle, name)
     select 't' || d, d, email, '', handle, 'Plan' from unnest($1::text[]) d, session.account where email = $2`,
    [decks, person.email],
  )
  await stack.admin.query(
    `insert into deck.template_share (template_id, email)
     select 't' || d, 'm' || k::text || '@example.com' from unnest($1::text[]) d, generate_series(1, $2) k`,
    [decks, people],
  )
  const scope = `plan${prefix}`
  await stack.admin.query(
    "insert into deck.agent_scope (scope, account, lost, touched) values ($1, $2, false, now())",
    [scope, person.email],
  )
  await stack.admin.query(
    "insert into deck.agent_read (scope, deck, made) select $1, $2 || n::text, false from generate_series(1, $3) n",
    [scope, prefix, reads],
  )
  const candidates = decks.slice(1 + reads)
  const params = [scope, target, person.email, candidates, reachCaps.readsPerChat]
  const { rows } = await stack.admin.query<{ "QUERY PLAN": readonly { Plan: PlanNode }[] }>(
    `explain (analyze, format json) ${audienceSql}`,
    params,
  )
  const touched = rowsTouched(rows[0]!["QUERY PLAN"][0]!.Plan)
  const readers = 1 + 2 * people
  expect(touched).toBeLessThan(20 * sources * readers)
  const started = performance.now()
  const answer = await stack.admin.query<{ readers: number; narrower: readonly unknown[] }>(audienceSql, params)
  console.log(
    `audience at the caps: ${String(sources)} sources by ${String(readers)} readers, ${String(touched)} plan rows, ${String(Math.round(performance.now() - started))} ms`,
  )
  expect(answer.rows[0]).toMatchObject({ readers: readers - 1, narrower: [] })
  const named = await stack.admin.query<{ "QUERY PLAN": readonly { Plan: PlanNode }[] }>(
    `explain (analyze, format json) ${targetNameSql}`,
    [target],
  )
  expect(rowsTouched(named.rows[0]!["QUERY PLAN"][0]!.Plan)).toBe(1)
}, 120_000)

it("bounds the check and asks when a chat holds more reads than the cap, without reading them all", async () => {
  const person = await stack.person("past")
  const seed = await stack.deckOf(person)
  const target = await stack.deckOf(person)
  const prefix = `p${randomBytes(3).toString("hex")}`
  const people = 100
  const reads = 25 * reachCaps.readsPerChat
  await stack.admin.query(
    `insert into deck.doom select (jsonb_populate_record(null::deck.doom, to_jsonb(d) || jsonb_build_object('id', $2 || n::text))).*
     from deck.doom d, generate_series(1, $3) n where d.id = $1`,
    [seed, prefix, reads],
  )
  await stack.admin.query(
    `insert into deck.deck_share (deck_id, email, role)
     select $1 || n::text, 'r' || k::text || '@example.com', 'can-view' from generate_series(1, $2) n, generate_series(1, $3) k`,
    [prefix, reads, people],
  )
  await stack.admin.query(
    `insert into deck.deck_share (deck_id, email, role) select $1, 'r' || k::text || '@example.com', 'can-view' from generate_series(1, $2) k`,
    [target, people],
  )
  const scope = `past${prefix}`
  await stack.admin.query(
    "insert into deck.agent_scope (scope, account, lost, touched) values ($1, $2, false, now())",
    [scope, person.email],
  )
  await stack.admin.query(
    "insert into deck.agent_read (scope, deck, made) select $1, $2 || n::text, false from generate_series(1, $3) n",
    [scope, prefix, reads],
  )
  const params = [scope, target, person.email, [], reachCaps.readsPerChat]
  const { rows } = await stack.admin.query<{ "QUERY PLAN": readonly { Plan: PlanNode }[] }>(
    `explain (analyze, format json) ${audienceSql}`,
    params,
  )
  const readers = 1 + people
  expect(rowsTouched(rows[0]!["QUERY PLAN"][0]!.Plan)).toBeLessThan(20 * reachCaps.readsPerChat * readers + 4 * reads)
  expect((await stack.admin.query<{ over: boolean }>(audienceSql, params)).rows[0]).toMatchObject({ over: true })
}, 120_000)
