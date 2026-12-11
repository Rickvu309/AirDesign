import { randomBytes } from "node:crypto"
import * as doom from "@airdesign/doom"
import type { Pool, PoolClient } from "pg"

import { createDoom, editDoom, removeDeletedLayers } from "../doom/doom-deck.js"
import { byPerson } from "../doom/edit-by.js"
import { startIds } from "../doom/doom-start.js"
import type { Sql } from "../platform/pool.js"
import { pathsFrom, walks, type Graph, type SpecState } from "./spec-graph.js"

const frame = doom.nodeId("r:1")
const card = doom.nodeId("r:2")
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const person: doom.Author = { kind: "person", id: "replay" }

type Answer = Awaited<ReturnType<typeof editDoom>>
type Held = { readonly kind: "read" | "write"; readonly go: () => void }

class Gated {
  held: Held | undefined
  reading = false
  free = false
  private arrived: (() => void) | undefined
  private readonly db: PoolClient
  constructor(db: PoolClient) {
    this.db = db
  }

  readonly sql = {
    query: async (text: string, values?: unknown[]) => {
      const kind = text.includes("update deck.doom\n") ? "write" : "read"
      if (!this.free && (kind === "write" || !this.reading)) {
        this.reading = false
        await new Promise<void>((go) => {
          this.held = { kind, go }
          this.arrived?.()
        })
      }
      return this.db.query(text, values)
    },
  } as unknown as Sql

  next(answer: Promise<Answer>) {
    return Promise.race([
      new Promise<undefined>((arrived) => {
        this.arrived = () => arrived(undefined)
      }),
      answer,
    ])
  }

  open() {
    this.free = true
    this.held?.go()
    this.held = undefined
  }

  release(reading: boolean) {
    const held = this.held
    if (held === undefined) throw new Error("no held query")
    this.held = undefined
    this.reading = reading
    held.go()
  }
}

type Run = {
  readonly db: PoolClient
  readonly email: string
  readonly deck: string
  base: number
  told: string
  gate: Gated | undefined
  answer: Promise<Answer> | undefined
  top: "F" | "K" | "none"
  below: "K" | "none"
}

const send = (db: Sql, run: Run, once: string, writes: readonly doom.Write[]) =>
  editDoom(db, { deck: run.deck as never, edit: { once, author: person, writes } }, byPerson(run.email))

async function landed(run: Run, once: string, writes: readonly doom.Write[]) {
  const answer = await send(run.db, run, once, writes)
  if (!answer.ok) throw new Error(`${once} was refused: ${JSON.stringify(answer)}`)
}

const aged = (run: Run, upTo: number) =>
  run.db.query("update deck.doom_edit set landed = now() - make_interval(days => $3) where deck = $1 and rev <= $2", [
    run.deck,
    upTo,
    doom.limits.undoDays + 1,
  ])

async function opened(db: PoolClient, email: string): Promise<Run> {
  const deck = `removal${randomBytes(6).toString("hex")}`
  await createDoom(db, { deck: deck as never }, email)
  const run: Run = {
    db,
    email,
    deck,
    base: 0,
    told: "none",
    gate: undefined,
    answer: undefined,
    top: "none",
    below: "none",
  }
  await landed(run, "seed", [
    { node: frame, prop: "type", value: "frame" },
    { node: frame, prop: "parent", value: at(startIds.slide) },
    { node: card, prop: "type", value: "shape" },
    { node: card, prop: "parent", value: at(frame) },
  ])
  run.base = (await db.query<{ rev: number }>("select rev from deck.doom where id = $1", [deck])).rows[0]!.rev
  await aged(run, run.base)
  return run
}

async function settled(run: Run, answer: Answer | undefined) {
  if (answer === undefined) return
  run.told = answer.ok ? "undone" : "refused"
  run.gate = undefined
  run.answer = undefined
  run.top = run.below
  run.below = "none"
}

async function step(run: Run, action: string, to: SpecState) {
  if (action === "DeleteK") {
    await landed(run, "delete-card", [{ node: card, prop: "parent", value: null }])
    run.top = "K"
  } else if (action === "DeleteF") {
    await landed(run, "delete-frame", [{ node: frame, prop: "parent", value: null }])
    run.below = run.top === "K" ? "K" : "none"
    run.top = "F"
  } else if (action === "OtherEdit")
    await landed(run, "other", [{ node: startIds.title, prop: "name", value: "Other" }])
  else if (action === "Tick") await aged(run, run.base + Number(to.old))
  else if (action === "Remove") {
    for (let removed = await removeDeletedLayers(run.db); removed > 0; removed = await removeDeletedLayers(run.db));
  } else if (action === "Press") {
    const gate = new Gated(run.db)
    const base = doom.rev(run.base + Number(run.top === "F" ? to.fS : to.kS))
    const writes =
      run.top === "F"
        ? [{ node: frame, prop: "parent" as const, value: at(startIds.slide), base }]
        : [{ node: card, prop: "parent" as const, value: at(frame), base }]
    const pressed = Promise.resolve().then(() => send(gate.sql, run, `undo-${run.top}`, writes))
    run.told = "none"
    run.gate = gate
    run.answer = pressed
    await settled(run, await gate.next(pressed))
  } else if (action === "Read" || action === "Write") {
    const { gate, answer } = run
    if (gate === undefined || answer === undefined) throw new Error(`${action} with nothing queued`)
    const next = gate.next(answer)
    gate.release(action === "Read")
    await settled(run, await next)
  } else throw new Error(`no step for ${action}`)
}

async function picture(run: Run) {
  const { rows } = await run.db.query<{ id: string; parent: { id: string } | null; rev: number }>(
    "select id, node -> 'parent' as parent, (revs ->> 'parent')::integer as rev from deck.doom_node where deck = $1 and id = any($2)",
    [run.deck, [frame, card]],
  )
  const deck = (
    await run.db.query<{ rev: number; removals: number }>("select rev, removals from deck.doom where id = $1", [
      run.deck,
    ])
  ).rows[0]!
  const row = (node: string) => rows.find(({ id }) => id === node)
  const f = row(frame)
  const k = row(card)
  return {
    rowF: f !== undefined,
    rowK: k !== undefined,
    ...(f === undefined ? {} : { fP: f.parent === null ? "none" : "S", fS: Math.max(0, f.rev - run.base) }),
    ...(k === undefined ? {} : { kP: k.parent === null ? "none" : "F", kS: Math.max(0, k.rev - run.base) }),
    n: deck.rev - run.base,
    removals: deck.removals,
    q: run.gate?.held === undefined ? "none" : run.gate.held.kind === "read" ? "queued" : "read",
    told: run.told,
    top: run.top,
    below: run.below,
  }
}

const expected = (state: SpecState) => ({
  rowF: state.rowF,
  rowK: state.rowK,
  ...(state.rowF === true ? { fP: state.fP, fS: state.fS } : {}),
  ...(state.rowK === true ? { kP: state.kP, kS: state.kS } : {}),
  n: state.n,
  removals: state.removals,
  q: state.q,
  told: state.told,
  top: state.top,
  below: state.below,
})

export async function replayLayerRemoval(graph: Graph, pool: Pool, email: string) {
  const failures: string[] = []
  const actions = new Set<string>()
  const left = walks(
    graph,
    pathsFrom(graph, (state) => state.n === 0 && state.top === "none"),
  ).values()
  let edges = 0
  const worker = async () => {
    const db = await pool.connect()
    try {
      for (const walk of left) {
        await db.query("begin")
        const run = await opened(db, email)
        try {
          let from = graph.states.get(walk.root)!
          for (const { action, to } of walk.steps) {
            const target = graph.states.get(to)!
            await step(run, action, target)
            edges += 1
            actions.add(action)
            const found = await picture(run)
            if (!doom.sameValue(found, expected(target))) {
              failures.push(
                `${JSON.stringify(from)} -${action}-> ${JSON.stringify(expected(target))}; the code: ${JSON.stringify(found)}`,
              )
              break
            }
            from = target
          }
        } finally {
          run.gate?.open()
          await run.answer
          await db.query("rollback")
        }
      }
    } finally {
      db.release()
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  return { failures, edges, actions: [...actions].sort() }
}
