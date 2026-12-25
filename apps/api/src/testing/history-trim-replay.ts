import { randomBytes } from "node:crypto"
import { readDeckId, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import type { Pool } from "pg"

import { createDoom, editDoom, runDoom, runPositions, sinceDoom } from "../doom/doom-deck.js"
import { startIds } from "../doom/doom-start.js"
import { pathsFrom, walks, type Graph, type SpecState } from "./spec-graph.js"
import { standIn } from "./stand-in.js"

const run = "run-1"
const bound = 2
const person: doom.Author = { kind: "person", id: "replay" }
const agent: doom.Author = { kind: "agent", id: "replay-agent", run }

type Walk = {
  readonly db: Pool
  readonly email: string
  readonly deck: DeckId
  readonly base: number
  old: number
  told: string
  marked: boolean
  stop: boolean
}

const trimCall = (walk: Walk, most: number) =>
  walk.db.query("select * from deck.trim_history($1, $2, $3, null, true)", [walk.deck, doom.limits.undoDays, most])

async function opened(db: Pool, email: string): Promise<Walk> {
  const named = readDeckId(`trimreplay${randomBytes(6).toString("hex")}`)
  if (!named.ok) throw new Error("bad deck id")
  await createDoom(db, { deck: named.deck }, email)
  const base = (await db.query<{ rev: number }>("select rev from deck.doom where id = $1", [named.deck])).rows[0]!.rev
  await db.query("update deck.doom_edit set landed = now() - interval '30 days' where deck = $1", [named.deck])
  const walk: Walk = { db, email, deck: named.deck, base, old: 0, told: "none", marked: false, stop: false }
  await trimCall(walk, base)
  return walk
}

async function held<T>(walk: Walk, then: () => Promise<T>): Promise<T> {
  if (!walk.stop) return then()
  const holder = await walk.db.connect()
  try {
    await holder.query("begin")
    await holder.query("select pg_advisory_xact_lock(hashtextextended('trim history ' || $1, 0))", [walk.deck])
    return await then()
  } finally {
    await holder.query("rollback")
    holder.release()
  }
}

async function landed(walk: Walk, edit: Record<string, unknown>) {
  const by = standIn(walk.email, edit.author as { readonly kind: string; readonly id: string })
  const answer = await held(walk, () => editDoom(walk.db, { deck: walk.deck, edit }, by, undefined, undefined, true))
  if (!answer.ok) throw new Error(`the edit was refused: ${JSON.stringify(answer)}`)
}

const rev = async (walk: Walk) =>
  (await walk.db.query<{ rev: number }>("select rev from deck.doom where id = $1", [walk.deck])).rows[0]!.rev

const whole = (edits: readonly unknown[]) => edits.every((edit) => Array.isArray((edit as { writes?: unknown }).writes))

async function caught(walk: Walk) {
  const n = (await rev(walk)) - walk.base
  const floor = (await picture(walk)).tr
  let marked = false
  let told = "caught"
  for (let k = 0; k < n; k += 1) {
    const answer = await sinceDoom(walk.db, { deck: walk.deck, rev: walk.base + k }, walk.email)
    const refused = !answer.ok && answer.refusal === "cursor"
    if (refused !== k < floor) told = `since ${String(k)} answered ${JSON.stringify(answer)}`
    if (answer.ok && !whole(answer.edits)) marked = true
  }
  walk.told = told
  walk.marked = marked
}

async function read(walk: Walk) {
  const answer = await runDoom(walk.db, { deck: walk.deck, run }, walk.email)
  if (!answer.ok) {
    walk.told = answer.refusal === "expired" ? "refused" : JSON.stringify(answer)
    walk.marked = false
    return
  }
  const first = answer.edits[0]
  const positions =
    first === undefined
      ? undefined
      : await runPositions(walk.db, { deck: walk.deck, rev: first.rev - 1, nodes: [startIds.title] }, walk.email)
  walk.told = "undone"
  walk.marked = !whole(answer.edits) || (first !== undefined && positions === undefined)
}

const setLanded = (walk: Walk, at: number, landed: string) =>
  walk.db.query(`update deck.doom_edit set landed = ${landed} where deck = $1 and rev = $2`, [
    walk.deck,
    walk.base + at,
  ])

async function step(walk: Walk, action: string) {
  const n = (await rev(walk)) - walk.base
  const cleared = () => {
    walk.told = "none"
    walk.marked = false
  }
  if (action === "LandPerson") {
    await landed(walk, {
      once: `person-${String(n)}`,
      author: person,
      writes: [{ node: startIds.slide, prop: "name", value: `Slide ${String(n)}` }],
    })
    cleared()
  } else if (action === "LandRun") {
    const written = await walk.db.query(
      "select 1 from deck.doom_edit where deck = $1 and edit #>> '{author,run}' = $2",
      [walk.deck, run],
    )
    await landed(walk, {
      once: `run-${String(n)}`,
      author: agent,
      ...(written.rows.length === 0 ? { phase: "start" } : {}),
      writes: [
        {
          node: startIds.title,
          prop: "box",
          value: { x: n, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false },
        },
      ],
    })
    cleared()
  } else if (action === "Tick") {
    walk.old += 1
    await setLanded(walk, walk.old, "now() - interval '8 days'")
    cleared()
  } else if (action === "ClockBack") {
    await setLanded(walk, walk.old, "now()")
    walk.old -= 1
    cleared()
  } else if (action === "Trim") {
    await trimCall(walk, bound)
    cleared()
  } else if (action === "Catch") await caught(walk)
  else if (action === "RunRead") await read(walk)
  else throw new Error(`no step for ${action}`)
}

async function picture(walk: Walk) {
  const deck = (
    await walk.db.query<{ rev: number; trimmed: number }>("select rev, trimmed from deck.doom where id = $1", [
      walk.deck,
    ])
  ).rows[0]!
  const rows = (
    await walk.db.query<{ rev: number; run: string | null; old: boolean }>(
      `select rev, edit #>> '{author,run}' as run, landed < now() - make_interval(days => $2) as old
       from deck.doom_edit where deck = $1 and rev > $3 order by rev`,
      [walk.deck, doom.limits.undoDays, walk.base],
    )
  ).rows
  const old = rows.findIndex((row) => !row.old)
  return {
    n: deck.rev - walk.base,
    run: rows.reduce((mask, row) => (row.run === run ? mask + 2 ** (row.rev - walk.base - 1) : mask), 0),
    old: old === -1 ? rows.length : old,
    tr: deck.trimmed - walk.base,
    told: walk.told,
    marked: walk.marked,
  }
}

const lands = (action: string) => action === "LandPerson" || action === "LandRun"

function stopped(graph: Graph, from: string, action: string, found: SpecState) {
  return graph.edges.some(
    (edge) => edge.from === from && edge.action === action && doom.sameValue(graph.states.get(edge.to), found),
  )
}

export async function replayHistoryTrim(graph: Graph, db: Pool, email: string, stopEvery = false) {
  const failures: string[] = []
  const actions = new Set<string>()
  const trims = ({ from, to, action }: Graph["edges"][number]) =>
    lands(action) && graph.states.get(from)!.tr !== graph.states.get(to)!.tr
  const wanted = stopEvery ? graph.edges.filter(trims) : graph.edges
  const left = walks(
    { ...graph, edges: wanted },
    pathsFrom(graph, (state: SpecState) => state.n === 0),
  ).values()
  let edges = 0
  const worker = async () => {
    for (const path of left) {
      const walk = await opened(db, email)
      let at = path.root
      let from = graph.states.get(at)!
      for (const { action, to } of path.steps) {
        const target = graph.states.get(to)!
        walk.stop = lands(action) && (stopEvery || target.tr === from.tr)
        await step(walk, action)
        edges += 1
        actions.add(action)
        let found = await picture(walk)
        if (lands(action) && found.tr === from.tr && target.tr !== from.tr && stopped(graph, at, action, found)) {
          await step(walk, "Trim")
          edges += 1
          found = await picture(walk)
        }
        if (!doom.sameValue(found, target)) {
          failures.push(
            `${JSON.stringify(from)} -${action}-> ${JSON.stringify(target)}; the code: ${JSON.stringify(found)}`,
          )
          break
        }
        at = to
        from = target
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  return { failures, edges, wanted: wanted.length, actions: [...actions].sort() }
}
