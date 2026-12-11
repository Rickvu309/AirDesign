import { describe, expect, it } from "vitest"
import {
  type Author,
  type Doom,
  type Landed,
  type RunEdit,
  type Write,
  applyEdit,
  isRefusal,
  measureWith,
  nodeId,
  redoRun,
  replacedBy,
  rev,
  undo,
} from "../index.js"
import { box, create, ids, once, person, sampleDeck } from "../testing/sample-deck.js"

const claude: Author = { kind: "agent", id: "claude", run: "a" }
const measure = measureWith({})

type World = { readonly doom: Doom; readonly log: readonly RunEdit[] }

function by(world: World, author: Author, writes: readonly Write[], extra: Partial<Landed> = {}): World {
  const edit: Landed = { once: once(), author, writes, ...extra, rev: rev(world.doom.rev + 1) }
  const after = applyEdit(world.doom, edit)
  if (isRefusal(after)) throw new Error(`refused ${JSON.stringify(after)}`)
  return { doom: after, log: [...world.log, { ...edit, replaced: replacedBy(world.doom, edit) }] }
}

function ran(): World {
  let world: World = { doom: sampleDeck(), log: [] }
  world = by(world, claude, [{ node: ids.card, prop: "opacity", value: 0.5 }], { phase: "start" })
  world = by(world, claude, [{ node: ids.title, prop: "opacity", value: 0.4 }])
  return by(world, person, [{ node: ids.caption, prop: "opacity", value: 0.8 }])
}

function undone(world: World): World {
  const run = world.log.filter((edit) => edit.author.run === "a")
  const turned = undo(
    world.doom,
    { run },
    {
      author: person,
      once: once(),
      measure,
      owned: new Set(),
      runUndo: { run: "a", undone: true },
    },
  )
  if (isRefusal(turned)) throw new Error("undo refused")
  return by(world, person, turned.edit.writes, { runUndo: { run: "a", undone: true } })
}

const redo = (world: World) =>
  redoRun(
    world.doom,
    { undo: world.log.at(-1)!, inserts: [] },
    { author: person, once: once(), measure, owned: new Set(), runUndo: { run: "a", undone: false } },
  )

const opacity = (doom: Doom, id: keyof typeof ids) => (doom.nodes.get(ids[id]) as { opacity?: number }).opacity ?? 1

describe("redo of a run someone undid", () => {
  it("brings back every value the run wrote when nothing it touched changed since the undo", () => {
    const back = undone(ran())
    expect(opacity(back.doom, "card")).toBe(1)
    const redone = redo(back)
    if (isRefusal(redone) || "changed" in redone) throw new Error(`redo refused ${JSON.stringify(redone)}`)
    expect(opacity(redone.after, "card")).toBe(0.5)
    expect(opacity(redone.after, "title")).toBe(0.4)
    expect(opacity(redone.after, "caption")).toBe(0.8)
    expect(redone.edit.runUndo).toEqual({ run: "a", undone: false })
    expect(redone.after.runs.get("a")?.undone).toBe(false)
  })

  it("names the layers changed since the undo and brings nothing back", () => {
    const back = by(undone(ran()), person, [{ node: ids.title, prop: "opacity", value: 0.9 }])
    const redone = redo({ ...back, log: back.log.slice(0, -1) })
    expect(redone).toEqual({ changed: [ids.title] })
  })

  it("checks every layer the undo wrote, whichever one changed since", () => {
    for (const id of ["card", "title"] as const) {
      const back = by(undone(ran()), person, [{ node: ids[id], prop: "opacity", value: 0.9 }])
      expect(redo({ ...back, log: back.log.slice(0, -1) })).toEqual({ changed: [ids[id]] })
    }
  })
})

it("names as staying a frame a redone run brought back when another agent since added a layer to it", () => {
  const frame = nodeId("a:1")
  let world: World = { doom: sampleDeck(), log: [] }
  world = by(world, claude, create(frame, "frame", ids.slide, { node: frame, prop: "box", value: box(10) }), {
    phase: "start",
  })
  const made = world.log[0]!
  world = undone(world)
  const redone = redoRun(
    world.doom,
    { undo: world.log.at(-1)!, inserts: [made] },
    { author: person, once: once(), measure, owned: new Set(), runUndo: { run: "a", undone: false } },
  )
  if (isRefusal(redone) || "changed" in redone) throw new Error(JSON.stringify(redone))
  world = by(world, person, redone.edit.writes, { runUndo: { run: "a", undone: false } })
  expect(world.doom.children.get(ids.slide)).toContain(frame)
  const other: Author = { kind: "agent", id: "aira", run: "b" }
  world = by(world, other, create(nodeId("b:1"), "shape", frame), { phase: "start" })
  const again = undo(
    world.doom,
    { run: [world.log.at(-2)!] },
    { author: person, once: once(), measure, owned: new Set(), runUndo: { run: "a", undone: true } },
  )
  if (isRefusal(again)) throw new Error(JSON.stringify(again))
  expect(again.edit.writes.filter((write) => write.node === frame)).toEqual([])
  expect(again.kept).toEqual([frame])
})
