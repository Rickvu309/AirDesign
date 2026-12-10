import { randomBytes } from "node:crypto"
import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import type { Pool } from "pg"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { openPool, type Sql } from "./index.js"
import { createDoom, editDoom, runPositions } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { standIn } from "./testing/stand-in.js"

const scannedSql = `
with recursive positions as materialized (
  select distinct on (write ->> 'node', write ->> 'prop')
    write ->> 'node' as node, write ->> 'prop' as prop, write -> 'value' as value
  from deck.doom_edit cross join lateral jsonb_array_elements(edit -> 'writes') with ordinality as w(write, at)
  where deck = $1 and rev <= $2 and write ->> 'prop' in ('box', 'parent')
  order by write ->> 'node', write ->> 'prop', rev desc, at desc
), ancestors(node) as (
  select unnest($3::text[])
  union
  select value ->> 'id' from positions join ancestors using (node)
  where prop = 'parent' and value ->> 'id' is not null
)
select node, prop, value from positions join ancestors using (node)
`

let admin = new Client()
let pool: Pool
let email = ""

beforeAll(async () => {
  const info = await postgresInfo()
  pool = openPool(info.deck, "doom-run-positions")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  email = `positions${randomBytes(4).toString("hex")}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
})

afterAll(async () => {
  await Promise.all([pool.end(), admin.end()])
})

function seeded(seed: number) {
  let state = seed >>> 0
  return (below: number) => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return state % below
  }
}

const box = (rotation: number) => ({ x: 0, y: 0, w: 100, h: 50, rotation, flipH: false, flipV: false })
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })

async function randomHistory(seed: number, edits: number, people: boolean) {
  const pick = seeded(seed)
  const deck = `positions${randomBytes(6).toString("hex")}` as never
  await createDoom(pool, { deck }, email)
  const parentOf = new Map<doom.NodeId, doom.NodeId | null>([
    [startIds.title, startIds.slide],
    [startIds.subtitle, startIds.slide],
  ])
  const frames = new Set<doom.NodeId>()
  const live = () => [...parentOf].flatMap(([node, parent]) => (parent === null ? [] : [node]))
  const under = (node: doom.NodeId, root: doom.NodeId): boolean => {
    for (let at: doom.NodeId | null | undefined = node; at !== undefined && at !== null; at = parentOf.get(at))
      if (at === root) return true
    return false
  }
  let made = 0
  let run = 0
  for (let step = 0; step < edits; step += 1) {
    const writes: doom.Write[] = []
    const before = new Map(parentOf)
    for (let op = 0; op < 1 + pick(3); op += 1) {
      const layers = live()
      const containers = [startIds.slide, ...[...frames].filter((frame) => parentOf.get(frame) !== null)]
      const choice = pick(10)
      if (choice < 3 || layers.length === 0) {
        made += 1
        const node = doom.nodeId(`t:${String(made)}`)
        const frame = pick(2) === 0
        const parent = containers[pick(containers.length)]!
        writes.push(
          { node, prop: "type", value: frame ? "frame" : "shape" } as doom.Write,
          { node, prop: "parent", value: at(parent) } as doom.Write,
          { node, prop: "box", value: box(pick(360)) } as doom.Write,
        )
        parentOf.set(node, parent)
        if (frame) frames.add(node)
        continue
      }
      const node = layers[pick(layers.length)]!
      if (choice < 6) {
        writes.push({ node, prop: "box", value: box(pick(360)) } as doom.Write)
      } else if (choice < 9) {
        const targets = containers.filter((target) => !under(target, node))
        const parent = targets[pick(targets.length)]!
        writes.push({ node, prop: "parent", value: at(parent) } as doom.Write)
        parentOf.set(node, parent)
      } else if (node !== startIds.title) {
        writes.push({ node, prop: "parent", value: null } as doom.Write)
        parentOf.set(node, null)
      }
    }
    const byPerson = people && pick(4) === 0
    const starting = !byPerson && (run === 0 || pick(5) === 0)
    if (starting) run += 1
    const author: doom.Author = byPerson
      ? { kind: "person", id: "tab-1" }
      : { kind: "agent", id: "aira", run: `run-${String(run)}` }
    const edit = { once: `e${String(step)}`, author, writes, ...(starting ? { phase: "start" } : {}) }
    const landed = await editDoom(pool, { deck, edit }, standIn(email, author))
    if (landed.ok) continue
    expect(landed).toMatchObject({ refusal: "edit" })
    parentOf.clear()
    for (const [node, parent] of before) parentOf.set(node, parent)
  }
  const rev = (await admin.query<{ rev: number }>("select rev from deck.doom where id = $1", [deck])).rows[0]!.rev
  return { deck, rev, nodes: [startIds.title, startIds.subtitle, ...[...parentOf.keys()]], pick }
}

function counted(inner: Pool) {
  const scans = { count: 0 }
  const db = new Proxy(inner, {
    get(target, name) {
      if (name !== "query") return Reflect.get(target, name, target) as unknown
      return (text: string, values: unknown[] = []) => {
        if (text.includes("jsonb_array_elements(coalesce(edit -> 'writes', edit -> 'kept'))")) scans.count += 1
        return target.query(text, values)
      }
    },
  }) as unknown as Sql
  return { db, scans }
}

const scanned = async (deck: string, rev: number, nodes: readonly doom.NodeId[]) => {
  const { rows } = await admin.query<{ node: string; prop: string; value: unknown }>(scannedSql, [deck, rev, nodes])
  const parents = new Map(
    rows.flatMap(({ node, prop, value }) =>
      prop === "parent" && value !== null ? [[node, (value as { id: string }).id]] : [],
    ),
  )
  const rotations = new Map(
    rows.flatMap(({ node, prop, value }) =>
      prop === "box" && value !== null ? [[node, (value as { rotation: number }).rotation]] : [],
    ),
  )
  return { parent: (node: doom.NodeId) => parents.get(node), rotation: (node: doom.NodeId) => rotations.get(node) ?? 0 }
}

const everyNode = (nodes: readonly doom.NodeId[]) => [...Object.values(startIds), ...nodes]
const answer = (
  positions: { parent: (node: doom.NodeId) => string | undefined; rotation: (node: doom.NodeId) => number } | undefined,
  nodes: readonly doom.NodeId[],
) => everyNode(nodes).map((node) => `${node} ${String(positions?.parent(node))} ${String(positions?.rotation(node))}`)

async function compared(seed: number, edits: number, people: boolean) {
  const history = await randomHistory(seed, edits, people)
  const { db, scans } = counted(pool)
  let asked = 0
  for (let rev = 1; rev <= history.rev; rev += 1)
    for (let ask = 0; ask < 2; ask += 1) {
      const nodes = [...new Set([0, 1, 2].map(() => history.nodes[history.pick(history.nodes.length)]!))]
      const fast = answer(await runPositions(db, { deck: history.deck, rev, nodes }, email), history.nodes)
      const full = answer(await scanned(history.deck, rev, nodes), history.nodes)
      expect({ seed, rev, nodes, fast }).toEqual({ seed, rev, nodes, fast: full })
      asked += 1
    }
  return { asked, scanned: scans.count }
}

it("answers every past position the same as reading every edit, without reading them when agents wrote since", async () => {
  for (const seed of [1, 2, 3, 4]) {
    const { asked, scanned } = await compared(seed, 40, false)
    expect(asked).toBeGreaterThan(80)
    expect(scanned).toBe(0)
  }
}, 120_000)

it("answers every past position the same as reading every edit when people edit between agent runs", async () => {
  let fallbacks = 0
  let asked = 0
  for (const seed of [11, 12, 13, 14]) {
    const found = await compared(seed, 40, true)
    fallbacks += found.scanned
    asked += found.asked
  }
  expect(fallbacks).toBeGreaterThan(0)
  expect(fallbacks).toBeLessThan(asked)
}, 120_000)
