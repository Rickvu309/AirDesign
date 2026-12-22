import { describe, expect, it } from "vitest"
import {
  applyEdit,
  isRefusal,
  nodeId,
  replacedBy,
  rev,
  type Author,
  type Doom,
  type Landed,
  type Refusal,
  type RunEdit,
  type Write,
} from "../index.js"
import { invertRun } from "../history/index.js"
import { create, ids, land, once, person, sampleDeck } from "../testing/sample-deck.js"

const claude = (run: string): Author => ({ kind: "agent", id: "claude", run })
const second = nodeId("t:20")
const shape = nodeId("t:21")

type World = { readonly doom: Doom; readonly log: readonly RunEdit[]; readonly starts: ReadonlyMap<string, Doom> }

function send(world: World, author: Author, writes: readonly Write[]): World | Refusal {
  const run = author.run ?? ""
  const edit: Landed = {
    once: once(),
    author,
    writes,
    ...(world.starts.has(run) || author.kind !== "agent" ? {} : { phase: "start" as const }),
    rev: rev(world.doom.rev + 1),
  }
  const after = applyEdit(world.doom, edit)
  if (isRefusal(after)) return after
  return {
    doom: after,
    log: [...world.log, { ...edit, replaced: replacedBy(world.doom, edit) }],
    starts: edit.phase === "start" ? new Map(world.starts).set(run, world.doom) : world.starts,
  }
}

function sent(world: World, author: Author, writes: readonly Write[]): World {
  const result = send(world, author, writes)
  if (isRefusal(result)) throw new Error(`refused ${JSON.stringify(result)}`)
  return result
}

const opened = (): World => ({
  doom: land(sampleDeck(), [...create(second, "slide", ids.row), ...create(shape, "shape", second)]),
  log: [],
  starts: new Map(),
})

const nodeOf = (world: World, id: typeof shape) => world.doom.nodes.get(id) as unknown as Record<string, unknown>

describe("several runs of one agent on one deck", () => {
  it("keeps every run of one agent running, and lands the writes each sends in its own run", () => {
    let world = sent(opened(), claude("c1"), [{ node: ids.card, prop: "name", value: "One" }])
    world = sent(world, claude("c2"), [{ node: shape, prop: "name", value: "Two" }])
    world = sent(world, claude("c1"), [{ node: ids.card, prop: "opacity", value: 0.5 }])
    world = sent(world, claude("c2"), [{ node: shape, prop: "opacity", value: 0.3 }])
    expect(world.doom.runs.get("c1")).toMatchObject({ phase: "running", agent: "claude", wrote: world.doom.rev - 1 })
    expect(world.doom.runs.get("c2")).toMatchObject({ phase: "running", agent: "claude", wrote: world.doom.rev })
    expect(nodeOf(world, ids.card)).toMatchObject({ name: "One", opacity: 0.5 })
    expect(nodeOf(world, shape)).toMatchObject({ name: "Two", opacity: 0.3 })
  })

  it("takes back only one run's layers when a person undoes it while its sibling wrote another slide", () => {
    let world = sent(opened(), claude("c1"), [{ node: ids.card, prop: "name", value: "One" }])
    world = sent(world, claude("c2"), [{ node: shape, prop: "name", value: "Two" }])
    world = sent(world, claude("c1"), [{ node: ids.card, prop: "opacity", value: 0.5 }])
    world = sent(world, claude("c2"), [{ node: shape, prop: "opacity", value: 0.3 }])
    const undone = invertRun(
      world.doom,
      world.log.filter((edit) => edit.author.run === "c1"),
      new Set(),
      world.starts.get("c1"),
    )
    const after = sent(world, person, undone.writes)
    expect(nodeOf(after, ids.card)).not.toHaveProperty("name")
    expect(nodeOf(after, ids.card)).not.toHaveProperty("opacity")
    expect(nodeOf(after, shape)).toMatchObject({ name: "Two", opacity: 0.3 })
    expect(new Set(undone.writes.map((write) => write.node))).toEqual(new Set([ids.card]))
  })
})
