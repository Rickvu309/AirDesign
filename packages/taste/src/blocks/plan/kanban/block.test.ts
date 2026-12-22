import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const tree = block("kanban", props, { theme, size: formats[0]!.size })
  const grown = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [tree] }] })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const stored = (node: doom.Resolved) => grown.doom.nodes.get(node.id as doom.NodeId)!
  const textOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.chars
  const all = (node: doom.Resolved): doom.Resolved[] => [node, ...node.children.flatMap(all)]
  const texts = (node: doom.Resolved) => all(node).flatMap((each) => (textOf(each) === undefined ? [] : [textOf(each)]))
  return root!.children.map(texts)
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`kanban drew ${JSON.stringify(props)}`)
}

const states = [{ name: "To do" }, { name: "Doing", limit: "2" }, { name: "Done" }]

describe("the kanban", () => {
  it("puts each card in its state's column, counts a limited state in its heading and writes None in an empty one", () => {
    expect(
      drawn({
        states,
        cards: [
          { state: "Doing", name: "Lease the vans", owner: "Jonas", tag: "Blocked" },
          { state: "To do", name: "Train the crews" },
        ],
      }),
    ).toEqual([
      ["To do", "Train the crews"],
      ["Doing: 1 of 2", "Lease the vans", "Jonas", "Blocked"],
      ["Done", "None"],
    ])
  })

  it("refuses a card in no state and a limit that is not a count", () => {
    expect(refusal({ states, cards: [{ state: "Later", name: "Hire" }] }).message).toMatch(/"Later"/)
    expect(refusal({ states: [{ name: "To do", limit: "few" }, ...states.slice(1)], cards: [] })).toMatchObject({
      field: "states",
    })
  })

  it("notes two states, six or seven states and six cards in one state, and draws them", () => {
    const board = (count: number) => ({
      states: Array.from({ length: count }, (_, at) => ({ name: `State ${String(at + 1)}` })),
      cards: [],
    })
    const crowded = Array.from({ length: 6 }, (_, at) => ({ state: "To do", name: `Task ${String(at + 1)}` }))
    expect(drawnNotes("kanban", {})).toMatchObject({ notes: [], problems: [] })
    for (const [props, field, code, said] of [
      [board(2), "states", "block-form", "checklist"],
      [board(6), "states", "block-count", "6 states"],
      [board(7), "states", "block-count", "7 states"],
      [{ states, cards: crowded }, "cards", "block-count", "6 cards"],
    ] as const)
      expect(drawnNotes("kanban", props), said).toMatchObject({
        notes: [{ field, code, note: expect.stringContaining(said) }],
        problems: [],
      })
  })
})
