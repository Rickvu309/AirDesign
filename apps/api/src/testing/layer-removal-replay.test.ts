import { randomBytes } from "node:crypto"
import { afterAll, beforeAll, expect, it } from "vitest"

import { openPool } from "../index.js"
import { postgresInfo } from "./harness.js"
import { replayLayerRemoval } from "./layer-removal-replay.js"
import { specGraph, type Graph } from "./spec-graph.js"

let pool: ReturnType<typeof openPool>
let graph: Graph
const email = `removal${randomBytes(4).toString("hex")}@example.com`

beforeAll(async () => {
  const info = await postgresInfo()
  pool = openPool(info.admin, "layer-removal-replay")
  await pool.query("insert into session.account (email) values ($1)", [email])
  graph = await specGraph("layer-removal", "LayerRemoval")
}, 60_000)

afterAll(async () => {
  await pool.end()
})

it(
  "drives every delete, clock tick, removal and two-part undo landing of the layer-removal model through Postgres",
  { timeout: 120_000 },
  async () => {
    const replayed = await replayLayerRemoval(graph, pool, email)
    expect(replayed.failures.slice(0, 5)).toEqual([])
    expect(replayed.edges).toBeGreaterThanOrEqual(graph.edges.length)
    expect(replayed.actions).toEqual(["DeleteF", "DeleteK", "OtherEdit", "Press", "Read", "Remove", "Tick", "Write"])
  },
)
