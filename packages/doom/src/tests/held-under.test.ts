import { describe, expect, it } from "vitest"
import { applyEdit } from "../history/index.js"
import {
  type Doom,
  type Landed,
  type NodeId,
  type Write,
  foldToJson,
  isRefusal,
  nodeId,
  readFold,
  rev,
} from "../model/index.js"
import { agent, box, ids, once, person, sampleDeck } from "../testing/sample-deck.js"

const moved = 120

type Json = { nodes: Record<string, object> }

function oldDeepDeck(deep: number): Doom {
  const json = foldToJson(sampleDeck()) as Json
  const plant = (id: string, type: string, parent: string) => {
    json.nodes[id] = { id, rev: 1, type, parent: { id: parent, at: "a0" }, box: box(0) }
  }
  for (let at = 0; at < deep; at += 1) plant(`d:${String(at)}`, "frame", at === 0 ? ids.slide : `d:${String(at - 1)}`)
  for (let at = 0; at < moved; at += 1) {
    plant(`f:${String(at)}`, "frame", ids.slide)
    plant(`s:${String(at)}`, "shape", `f:${String(at)}`)
  }
  plant("g:1", "frame", ids.slide)
  for (let at = 0; at < 400; at += 1) plant(`h:${String(at)}`, "shape", "g:1")
  return readFold(json)!
}

function readsToNestAndLift(deep: number): number {
  const before = oldDeepDeck(deep)
  let reads = 0
  const counted = <T extends object>(map: T) =>
    new Proxy(map, {
      get(target, key) {
        if (key === "get") reads += 1
        const value: unknown = Reflect.get(target, key, target)
        return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value
      },
    })
  const writes: Write[] = [
    { node: nodeId("g:1"), prop: "parent", value: null },
    ...[nodeId(`d:${String(deep - 1)}`), ids.slide].flatMap((id) =>
      Array.from({ length: moved }, (_, at): Write => ({
        node: nodeId(`f:${String(at)}`),
        prop: "parent",
        value: { id, at: "a0" },
      })),
    ),
  ]
  const after = applyEdit(
    { ...before, nodes: counted(before.nodes), children: counted(before.children) },
    { once: "lift", author: { kind: "person", id: "p" }, writes, rev: rev(before.rev + 1) },
  )
  expect(isRefusal(after)).toBe(false)
  return reads
}

it("nests layers under a deep frame and lifts them out after deleting a full frame without reading either per write", () => {
  expect(readsToNestAndLift(160)).toBeLessThan(readsToNestAndLift(40) + 120 + moved)
})

const tree = {
  frame: nodeId("w:1"),
  leaf: nodeId("w:2"),
  chain: [nodeId("w:3"), nodeId("w:4"), nodeId("w:5"), nodeId("w:6")],
  deep: nodeId("w:7"),
  loose: nodeId("w:8"),
  other: nodeId("w:9"),
  late: nodeId("w:10"),
}

function bushyDeck(): Doom {
  const json = foldToJson(sampleDeck()) as Json
  const plant = (id: string, type: string, parent: string, at = "a0") => {
    json.nodes[id] = { id, rev: 1, type, parent: { id: parent, at }, box: box(0) }
  }
  plant(tree.frame, "frame", ids.slide)
  plant(tree.leaf, "shape", tree.frame, "a0")
  tree.chain.forEach((id, at) => plant(id, "frame", at === 0 ? tree.frame : tree.chain[at - 1]!, "a1"))
  plant(tree.deep, "shape", tree.chain.at(-1)!)
  plant(tree.loose, "frame", ids.slide)
  plant(tree.other, "frame", ids.slide)
  return readFold(json)!
}

const by = (author: Landed["author"], doom: Doom, writes: readonly Write[], phase?: "start") =>
  applyEdit(doom, { once: once(), author, writes, rev: rev(doom.rev + 1), ...(phase === undefined ? {} : { phase }) })

const into = (id: NodeId): Write["value"] => ({ id, at: "a5" })
const newLate = (parent: NodeId): Write[] => [
  { node: tree.late, prop: "type", value: "shape" },
  { node: tree.late, prop: "parent", value: into(parent) },
]

it("refuses moving a frame under a layer deep below its second child", () => {
  expect(
    by(person, bushyDeck(), [{ node: tree.frame, prop: "parent", value: into(tree.chain.at(-1)!) }]),
  ).toMatchObject({
    refused: "cycle",
    node: tree.frame,
  })
})

it("refuses a new layer deep under a frame deleted in the same edit, and lands it once that frame is restored", () => {
  const doom = bushyDeck()
  const gone: Write = { node: tree.frame, prop: "parent", value: null }
  const back: Write = { node: tree.frame, prop: "parent", value: into(ids.slide) }
  expect(by(person, doom, [gone, ...newLate(tree.chain.at(-1)!)])).toMatchObject({
    refused: "missing",
    node: tree.late,
  })
  expect(isRefusal(by(person, doom, [gone, back, ...newLate(tree.chain.at(-1)!)]))).toBe(false)
})

const later = nodeId("w:11")
const newLater = (parent: NodeId): Write[] => [
  { node: later, prop: "type", value: "shape" },
  { node: later, prop: "parent", value: into(parent) },
]

it("refuses a new layer under a frame deleted after a layer below it was placed in the same edit", () => {
  const writes: Write[] = [
    { node: tree.other, prop: "parent", value: null },
    ...newLate(tree.chain.at(-1)!),
    { node: tree.frame, prop: "parent", value: null },
    ...newLater(tree.chain.at(-1)!),
  ]
  expect(by(person, bushyDeck(), writes)).toMatchObject({ refused: "missing", node: later })
})

it("refuses a new layer under a frame moved into another frame that is deleted later in the same edit", () => {
  const writes: Write[] = [
    { node: tree.other, prop: "parent", value: null },
    ...newLate(tree.chain.at(-1)!),
    { node: tree.other, prop: "parent", value: into(ids.slide) },
    { node: tree.chain[2]!, prop: "parent", value: into(tree.loose) },
    { node: tree.loose, prop: "parent", value: null },
    ...newLater(tree.chain.at(-1)!),
  ]
  expect(by(person, bushyDeck(), writes)).toMatchObject({ refused: "missing", node: later })
})

it("treats deleting again a frame deleted in an earlier edit as no deletion in this edit", () => {
  const doom = by(person, bushyDeck(), [{ node: tree.frame, prop: "parent", value: null }]) as Doom
  const plain = by(person, doom, newLate(tree.chain[1]!))
  const again = by(person, doom, [{ node: tree.frame, prop: "parent", value: null }, ...newLate(tree.chain[1]!)])
  expect(isRefusal(again)).toBe(isRefusal(plain))
})

describe("an agent run while a person holds a layer deep in a frame", () => {
  const run = agent("r1")
  const held = () => {
    const started = by(run, bushyDeck(), [], "start") as Doom
    return by(person, started, [{ node: tree.deep, prop: "name", value: "Mine" }]) as Doom
  }

  it("refuses the agent moving or deleting any frame above that layer", () => {
    const doom = held()
    for (const node of [tree.frame, tree.chain[0]!, tree.chain[2]!])
      for (const value of [null, into(tree.other)])
        expect(by(run, doom, [{ node, prop: "parent", value }]), node).toMatchObject({ refused: "person", node })
  })

  it("still refuses after the agent moves an unrelated frame into or out of that frame in the same edit", () => {
    const doom = held()
    const moves: Write[] = [
      { node: tree.loose, prop: "parent", value: into(tree.chain[0]!) },
      { node: tree.loose, prop: "parent", value: into(tree.other) },
    ]
    for (const value of [null, into(tree.other)])
      expect(by(run, doom, [...moves, { node: tree.frame, prop: "parent", value }])).toMatchObject({
        refused: "person",
        node: tree.frame,
      })
  })

  it("lands the agent moving and deleting layers that do not hold it, before and after same-edit moves", () => {
    const doom = held()
    const landed = by(run, doom, [
      { node: tree.leaf, prop: "parent", value: into(tree.other) },
      { node: tree.loose, prop: "parent", value: into(tree.chain[1]!) },
      { node: tree.loose, prop: "parent", value: into(tree.other) },
      { node: tree.other, prop: "parent", value: into(tree.chain[0]!) },
      { node: tree.other, prop: "parent", value: null },
    ])
    expect(isRefusal(landed)).toBe(false)
  })
})
