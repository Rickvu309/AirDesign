import fc from "fast-check"
import { expect, it } from "vitest"
import { applyEdit } from "../history/apply-edit.js"
import type { Author, Doom, Edit, Landed, Write } from "../model/doom.js"
import { doomFromTree } from "../history/doom-tree.js"
import { onDeck, parentOf } from "../model/doom-walk.js"
import { foldToJson, readFold } from "../model/fold-json.js"
import { type NodeId, nodeId, rev } from "../model/ids.js"
import { type RunEdit, replacedBy } from "../history/invert-run.js"
import { orderKeyBetween } from "../model/order-key.js"
import { type NodeType, holds } from "../model/props.js"
import { isRefusal } from "../model/refusal.js"
import { measure, plainTheme, spot, words } from "../testing/doom-fixtures-art.js"
import { attached } from "../testing/line-end-fixtures.js"
import { undo } from "../history/undo.js"
import { onTop } from "../history/view-of.js"

const tab: Author = { kind: "person", id: "tab" }
const other: Author = { kind: "person", id: "other" }
const aira: Author = { kind: "agent", id: "aira", run: "a" }

const grown = doomFromTree({
  theme: plainTheme,
  name: "Board pack",
  slides: [
    {
      children: [
        { type: "shape", name: "title", props: { role: "title", box: spot(80, 60, 900, 120), text: words("Plan") } },
        { type: "shape", name: "t", props: { box: spot(300, 300, 100, 50) } },
        { type: "shape", name: "u", props: { box: spot(600, 400, 100, 50) } },
        {
          type: "frame",
          name: "j",
          props: { box: spot(100, 100, 400, 200) },
          children: [{ type: "shape", name: "l", props: attached }],
        },
        { type: "frame", name: "k", props: { box: spot(900, 300, 300, 200) } },
      ],
    },
    { name: "two", children: [{ type: "shape", name: "v", props: { box: spot(80, 60, 200, 100) } }] },
  ],
})

const node = (name: string) => grown.ids[name]!
const [first, second] = grown.slides as [NodeId, NodeId]
const row = parentOf(grown.doom.nodes.get(first))!.id
const into = (parent: NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const write = (id: NodeId, prop: string, value: unknown): Write => ({ node: id, prop: prop as never, value })
const added = fc.nat(5).map((at) => nodeId(`r:${String(at)}`))

const oneWrite: fc.Arbitrary<readonly Write[]> = fc.oneof(
  fc
    .tuple(fc.constantFrom("t", "u", "j", "k", "v"), fc.integer({ min: 0, max: 1500 }))
    .map(([name, x]) => [write(node(name), "box", spot(x, 300, 100, 50))]),
  fc.constantFrom("t", "u", "j", "k", "l", "v", "title").map((name) => [write(node(name), "parent", null)]),
  fc
    .tuple(fc.constantFrom("t", "u", "l", "v"), fc.constantFrom("j", "k"))
    .map(([name, frame]) => [write(node(name), "parent", into(node(frame)))]),
  fc.constantFrom("t", "u", "j").map((name) => [write(node(name), "parent", into(second))]),
  fc.constantFrom("Plan", "Q3", "").map((chars) => [write(node("title"), "text", words(chars))]),
  fc.constantFrom("j", "k", "t").map((name) => [write(node(name), "hidden", true)]),
  fc.constantFrom(first, second).map((slide) => [write(slide, "parent", null)]),
  added.map((id) => [write(id, "type", "slide"), write(id, "parent", into(row))]),
  fc
    .tuple(added, fc.constantFrom(first, node("j"), node("k")))
    .map(([id, parent]) => [write(id, "type", "shape"), write(id, "parent", into(parent))]),
  fc.tuple(added, fc.constantFrom(first, second)).map(([id, slide]) => {
    const child = nodeId(id.replace("r:", "c:"))
    return [
      write(id, "type", "frame"),
      write(id, "parent", into(slide)),
      write(id, "origin", { block: "card", props: {} }),
      write(child, "type", "shape"),
      write(child, "parent", into(id)),
      write(child, "text", words("Block")),
    ]
  }),
)

type Act =
  | { readonly by: "tab" | "other" | "run"; readonly writes: readonly Write[] }
  | { readonly does: "stop" | "undo" | "redo" | "undo-run" | "agent-undo-run" }

const acts: fc.Arbitrary<readonly Act[]> = fc.array(
  fc.oneof(
    {
      weight: 6,
      arbitrary: fc
        .tuple(fc.constantFrom("tab", "other", "run" as const), fc.array(oneWrite, { minLength: 1, maxLength: 2 }))
        .map(([by, batch]): Act => ({ by, writes: batch.flat() })),
    },
    {
      weight: 3,
      arbitrary: fc
        .constantFrom("stop" as const, "undo" as const, "redo" as const, "undo-run" as const, "agent-undo-run" as const)
        .map((does): Act => ({ does })),
    },
  ),
  { minLength: 2, maxLength: 10 },
)

type Step = { readonly before: Doom; readonly edit: Landed }

type World = {
  fold: Doom
  readonly steps: Step[]
  readonly undone: Step[]
  readonly runLog: RunEdit[]
  started: Doom | undefined
  stopped: boolean
  count: number
}

function sound(doom: Doom) {
  const json = foldToJson(doom)
  const stored = readFold(JSON.parse(JSON.stringify(json)))
  expect(stored).toBeDefined()
  expect(foldToJson(stored!)).toEqual(json)
  expect(stored!.children).toEqual(new Map([...doom.children].filter(([, list]) => list.length > 0)))
  for (const run of doom.runs.values()) for (const id of run.guarded) expect(doom.nodes.has(id), id).toBe(true)
  for (const each of doom.nodes.values()) {
    const parent = parentOf(each)
    if (parent == null || !onDeck(doom.nodes, each.id)) continue
    const holder = doom.nodes.get(parent.id)!.type
    expect((holds[holder] as readonly NodeType[]).includes(each.type), `${holder} holds ${each.type}`).toBe(true)
  }
  for (const revs of doom.revs.values()) for (const at of revs.values()) expect(at).toBeLessThanOrEqual(doom.rev)
}

function landed(world: World, edit: Edit): Landed | undefined {
  const stamped: Landed = { ...edit, rev: rev(world.fold.rev + 1) }
  const after = applyEdit(world.fold, stamped)
  if (isRefusal(after)) return undefined
  sound(after)
  world.fold = after
  world.count += 1
  return stamped
}

function undoOf(world: World, step: Step | undefined, by: Author): Step | undefined {
  if (step === undefined) return undefined
  const before = world.fold
  const turned = undo(
    before,
    { step: step.edit, before: step.before },
    { author: by, once: once(world), measure, owned: new Set() },
  )
  if (isRefusal(turned) || turned.edit.writes.length === 0) return undefined
  const edit = landed(world, turned.edit)
  return edit === undefined ? undefined : { before, edit }
}

const once = (world: World) => `o-${String(world.fold.rev)}-${String(world.count)}`

function act(world: World, each: Act) {
  if ("by" in each) {
    const author = each.by === "run" ? aira : each.by === "other" ? other : tab
    if (each.by === "run" && world.stopped) return
    const phase = each.by === "run" && world.started === undefined ? ({ phase: "start" } as const) : {}
    const edit: Edit = { once: once(world), author, writes: each.writes, ...phase }
    const before = world.fold
    const sent = landed(world, each.by === "run" ? edit : onTop(before, edit))
    if (sent === undefined) return
    if (each.by === "tab") world.steps.push({ before, edit: sent })
    if (each.by === "run") {
      world.started ??= before
      world.runLog.push({ ...sent, replaced: replacedBy(before, sent) })
    }
    return
  }
  if (each.does === "stop") {
    if (world.started === undefined || world.stopped) return
    if (landed(world, { once: once(world), author: aira, writes: [], phase: "stop" }) !== undefined)
      world.stopped = true
    return
  }
  if (each.does === "undo") {
    const step = undoOf(world, world.steps.pop(), tab)
    if (step !== undefined) world.undone.push(step)
    return
  }
  if (each.does === "redo") {
    const step = undoOf(world, world.undone.pop(), tab)
    if (step !== undefined) world.steps.push(step)
    return
  }
  if (world.runLog.length === 0) return
  const by = each.does === "agent-undo-run" ? aira : tab
  const turned = undo(
    world.fold,
    { run: world.runLog, started: world.started },
    { author: by, once: once(world), measure, owned: new Set(), runUndo: { run: "a", undone: true } },
  )
  if (!isRefusal(turned)) landed(world, turned.edit)
}

it("leaves every deck able to open after any mix of person, peer and agent edits, undo, redo and run undo", () => {
  sound(grown.doom)
  fc.assert(
    fc.property(acts, (list) => {
      const world: World = {
        fold: grown.doom,
        steps: [],
        undone: [],
        runLog: [],
        started: undefined,
        stopped: false,
        count: 0,
      }
      for (const each of list) act(world, each)
    }),
    { numRuns: 80 },
  )
})
