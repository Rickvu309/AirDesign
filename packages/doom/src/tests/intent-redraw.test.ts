import { describe, expect, it } from "vitest"
import type { TreeNode } from "../history/index.js"
import { compileIntent, type Intent } from "../intents/index.js"
import { childrenOf, type NodeId, propOf } from "../model/index.js"
import { agentDeck, build, lastChild, minter } from "../testing/agent-fixtures.js"
import { hex, ids } from "../testing/sample-deck.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

const box = (x: number, y: number) => ({ x, y, w: 90, h: 30, rotation: 0, flipH: false, flipV: false })
const shape = (name: string, x: number): TreeNode => ({ type: "shape", name, props: { box: box(x, 10) } })
const frame: TreeNode = {
  type: "frame",
  name: "Screen",
  props: { box: { ...box(0, 0), w: 400, h: 300 } },
  children: [shape("One", 0), shape("Two", 100), shape("Three", 200)],
}

function drawn() {
  const deck = build(agentDeck(), { op: "paste", parent: ids.slide, piece: frame }, minter("s"))
  const screen = lastChild(deck, ids.slide).id
  const [one, two, three] = childrenOf(deck, screen).map(({ id }) => id) as [NodeId, NodeId, NodeId]
  const names = (view = deck) => childrenOf(view, screen).map((node) => propOf(node, "name"))
  return { deck, screen, one, two, three, names }
}

describe("drawing a frame again", () => {
  it("changes, adds and takes away parts in one step, and leaves every other part as it was", () => {
    const { deck, screen, one, two, three, names } = drawn()
    const fills = [{ kind: "solid" as const, color: hex(0x112233) }]
    const after = build(deck, {
      op: "redraw",
      target: screen,
      props: new Map([[one, { fills, box: box(5, 10) }]]),
      added: [
        { parent: screen, after: null, pieces: [shape("First", 300)] },
        { parent: screen, after: two, pieces: [shape("Four", 400), shape("Five", 500)] },
      ],
      gone: [three],
    })
    expect(names(after)).toEqual(["First", "One", "Two", "Four", "Five"])
    expect(propOf(after.nodes.get(one), "fills")).toEqual(fills)
    expect(propOf(after.nodes.get(one), "box")).toEqual(box(5, 10))
    expect(after.nodes.get(two)).toEqual(deck.nodes.get(two))
  })

  it("lifts a part over another one, below the parts that are added there", () => {
    const { deck, screen, one, three, names } = drawn()
    const added = [{ parent: screen, after: three, lifted: [one], pieces: [shape("Four", 300)] }]
    const after = build(deck, { op: "redraw", target: screen, props: new Map(), added, gone: [] })
    expect(names(after)).toEqual(["Two", "Three", "One", "Four"])
  })

  it("writes nothing for a value that is already there", () => {
    const { deck, screen, one } = drawn()
    const same: Intent = {
      op: "redraw",
      target: screen,
      props: new Map([[one, { box: box(0, 10), fills: null }]]),
      added: [],
      gone: [],
    }
    expect(compileIntent(deck, same, minter(), placement, starts)).toEqual([])
  })

  it("refuses a part that is not in the frame", () => {
    const { deck, one, two } = drawn()
    const outside: Intent = { op: "redraw", target: one, props: new Map([[two, {}]]), added: [], gone: [] }
    expect(compileIntent(deck, outside, minter(), placement, starts)).toMatchObject({ refused: "missing", node: two })
  })
})
