import { randomBytes } from "node:crypto"
import { afterAll, beforeAll, expect, it } from "vitest"

import { openPool } from "../index.js"
import { postgresInfo } from "./harness.js"
import { replayHistoryTrim } from "./history-trim-replay.js"
import { specGraph, type Graph } from "./spec-graph.js"

let pool: ReturnType<typeof openPool>
let graph: Graph
const email = `trimreplay${randomBytes(4).toString("hex")}@example.com`

beforeAll(async () => {
  const info = await postgresInfo()
  pool = openPool(info.admin, "history-trim-replay")
  await pool.query("insert into session.account (email) values ($1)", [email])
  graph = await specGraph("history-trim", "HistoryTrim")
}, 60_000)

afterAll(async () => {
  await pool.end()
})

it(
  "drives every landing, clock move, trim, catch-up and run read of the history-trim model through Postgres",
  { timeout: 180_000 },
  async () => {
    const replayed = await replayHistoryTrim(graph, pool, email)
    expect(replayed.failures.slice(0, 5)).toEqual([])
    expect(replayed.edges).toBeGreaterThanOrEqual(graph.edges.length)
    expect(replayed.actions).toEqual(["Catch", "ClockBack", "LandPerson", "LandRun", "RunRead", "Tick", "Trim"])
  },
)

it(
  "keeps to the history-trim model when another trim holds the deck through a save that would trim",
  { timeout: 180_000 },
  async () => {
    const replayed = await replayHistoryTrim(graph, pool, email, true)
    expect(replayed.failures.slice(0, 5)).toEqual([])
    expect(replayed.wanted).toBeGreaterThan(0)
    expect(replayed.edges).toBeGreaterThanOrEqual(replayed.wanted)
  },
)
