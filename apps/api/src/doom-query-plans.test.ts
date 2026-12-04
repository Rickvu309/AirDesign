import { randomBytes } from "node:crypto"
import type { Pool } from "pg"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { openPool, type Sql } from "./index.js"
import { createDoom, openDoom } from "./doom/doom-deck.js"
import { runUndoRevs } from "./doom/doom-write.js"

type Plan = {
  readonly "Node Type": string
  readonly "Relation Name"?: string
  readonly "Index Name"?: string
  readonly "Rows Removed by Filter"?: number
  readonly Plans?: readonly Plan[]
}

let admin = new Client()
let pool: Pool
let email = ""

beforeAll(async () => {
  const info = await postgresInfo()
  pool = openPool(info.deck, "doom-query-plans")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  email = `plans${randomBytes(4).toString("hex")}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
})

afterAll(async () => {
  await Promise.all([pool.end(), admin.end()])
})

function recorded(inner: Pool) {
  const queries: { text: string; values: unknown[] }[] = []
  const db = new Proxy(inner, {
    get(target, name) {
      if (name !== "query") return Reflect.get(target, name, target) as unknown
      return (text: string, values: unknown[] = []) => {
        queries.push({ text, values })
        return target.query(text, values)
      }
    },
  }) as unknown as Sql
  return { db, queries }
}

async function planOf(query: { text: string; values: unknown[] }): Promise<Plan> {
  const { rows } = await admin.query<{ "QUERY PLAN": [{ Plan: Plan }] }>(
    `explain (analyze, format json) ${query.text}`,
    query.values,
  )
  return rows[0]!["QUERY PLAN"][0].Plan
}

function* walk(plan: Plan): Iterable<Plan> {
  yield plan
  for (const inner of plan.Plans ?? []) yield* walk(inner)
}

const scansOf = (plan: Plan, relation: string) => [...walk(plan)].filter((node) => node["Relation Name"] === relation)

async function deckWithHistory(edits: number) {
  const deck = `plans${randomBytes(6).toString("hex")}`
  await createDoom(pool, { deck: deck as never }, email)
  await admin.query(
    `insert into deck.doom_edit (deck, rev, once, edit)
    select $1, g, 'once-' || g, jsonb_build_object(
      'once', 'once-' || g, 'writes', '[]'::jsonb,
      'author', jsonb_build_object('kind', 'agent', 'id', 'agent-1', 'run', 'run-' || (g / 100)))
      || case when g % 1000 = 0
        then jsonb_build_object('runUndo', jsonb_build_object('run', 'run-' || (g / 100), 'undone', true))
        else '{}'::jsonb end
    from generate_series(2, $2::integer + 1) g`,
    [deck, edits],
  )
  await admin.query("analyze deck.doom_edit")
  return deck as never
}

it("finds an agent's undone runs through an index, not by reading every edit of the deck", async () => {
  const deck = await deckWithHistory(5_000)
  const { db, queries } = recorded(pool)

  expect([...(await runUndoRevs(db, deck, email, "agent-1"))]).toHaveLength(5)

  expect(queries).toHaveLength(1)
  const scans = scansOf(await planOf(queries[0]!), "doom_edit")
  expect(scans.map((scan) => scan["Index Name"])).toEqual(["doom_edit_run_undo"])
  expect(scans.map((scan) => scan["Rows Removed by Filter"] ?? 0)).toEqual([0])
})

it("reads the deck's layers once when it opens", async () => {
  const deck = await deckWithHistory(10)
  const { db, queries } = recorded(pool)

  expect(await openDoom(db, { deck, onces: [] }, email)).toMatchObject({ ok: true })

  const opens = queries.filter((query) => query.text.includes("doom_node"))
  expect(opens).toHaveLength(1)
  expect(scansOf(await planOf(opens[0]!), "doom_node")).toHaveLength(1)
})
