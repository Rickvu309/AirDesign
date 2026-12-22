import { randomBytes } from "node:crypto"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { admitCaller } from "./account/caller-log.js"
import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"
import type { Sql } from "./platform/pool.js"

let db: Sql
let admin = new Client()
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const pool = openPool(info.session, "caller-log")
  db = pool
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  close = async () => {
    await Promise.all([pool.end(), admin.end()])
  }
})

afterAll(async () => {
  await close()
})

async function account(): Promise<string> {
  const email = `log${randomBytes(4).toString("hex")}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
  return email
}

function counting(): { readonly sql: Sql; readonly count: () => number } {
  let queries = 0
  const counted = {
    query: (text: string, values?: unknown[]) => {
      queries += 1
      return db.query(text, values)
    },
    connect: async () => {
      const client = await (db as unknown as { connect: () => Promise<Sql & { release: () => void }> }).connect()
      return {
        query: (text: string, values?: unknown[]) => {
          queries += 1
          return client.query(text, values)
        },
        release: () => client.release(),
      }
    },
  }
  return { sql: counted as unknown as Sql, count: () => queries }
}

it("admits a known caller's next tool call with one statement", async () => {
  const email = await account()
  const now = Date.now()
  expect((await admitCaller(db, email, "tool", now, "agent-1")).ok).toBe(true)
  const counted = counting()
  expect((await admitCaller(counted.sql, email, "tool", now + 1, "agent-1")).ok).toBe(true)
  expect(counted.count()).toBe(1)
  const events = (await admin.query("select events from session.caller_log where email = $1", [email])).rows[0].events
  expect(events).toHaveLength(2)
})

it("reads the log under the lock when another server changed it, and refuses past the limit", async () => {
  const email = await account()
  const now = Date.now()
  expect((await admitCaller(db, email, "tool", now, "agent-1")).ok).toBe(true)
  const elsewhere = Array.from({ length: 300 }, (_, at) => ({ kind: "tool", at: now + at, agent: "agent-1" }))
  await admin.query("update session.caller_log set events = $2 where email = $1", [email, JSON.stringify(elsewhere)])
  expect((await admitCaller(db, email, "tool", now + 100, "agent-1")).ok).toBe(false)
})

it("admits each of many calls at once exactly once", async () => {
  const email = await account()
  const now = Date.now()
  expect((await admitCaller(db, email, "tool", now, "agent-1")).ok).toBe(true)
  const answers = await Promise.all(
    Array.from({ length: 20 }, (_, at) => admitCaller(db, email, "tool", now + 1 + at, "agent-1")),
  )
  expect(answers.every((answer) => answer.ok)).toBe(true)
  const events = (await admin.query("select events from session.caller_log where email = $1", [email])).rows[0].events
  expect(events).toHaveLength(21)
})
