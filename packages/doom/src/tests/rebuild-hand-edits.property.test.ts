import fc from "fast-check"
import { expect, it } from "vitest"
import { childrenOf, onDeck, propOf } from "../model/doom-walk.js"
import type { Doom, Write } from "../model/doom.js"
import type { TreeNode } from "../history/doom-tree.js"
import type { NodeId } from "../model/ids.js"
import { intentWrites } from "../intents/intent-edit.js"
import { land } from "../history/land.js"
import { isRefusal } from "../model/refusal.js"
import { ids, person } from "../testing/sample-deck.js"
import { agentDeck, build, lastChild, minter } from "../testing/agent-fixtures.js"
import { measure, spot, words } from "../testing/doom-fixtures-art.js"
import { solid } from "../testing/kpi-block.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

type Row = { readonly name: string; readonly value: string }
type Data = { readonly rows: readonly Row[]; readonly side: "Left" | "Right" }

const cities = ["Paris", "Leeds", "Oslo", "Lima", "Kyiv", "Pune"] as const
const data: fc.Arbitrary<Data> = fc.record({
  rows: fc
    .uniqueArray(fc.constantFrom(...cities), { minLength: 1, maxLength: 5 })
    .chain((names) =>
      fc.tuple(...names.map((name) => fc.constantFrom("1", "22", "333").map((value) => ({ name, value })))),
    ),
  side: fc.constantFrom("Left" as const, "Right" as const),
})

function board({ rows, side }: Data): TreeNode {
  return {
    type: "frame",
    name: "Board",
    props: { box: spot(0, 0, 600, 400), origin: { block: "board", props: { rows, side } } },
    children: (["Left", "Right"] as const).map((group, at) => ({
      type: "frame",
      name: group,
      props: { box: spot(at * 300, 0, 300, 400) },
      children:
        group !== side
          ? []
          : rows.map((row, index) => ({
              type: "frame" as const,
              name: `Row: ${row.name}`,
              props: { box: spot(0, index * 60, 300, 60) },
              children: [
                { type: "shape" as const, name: "Name", props: { box: spot(0, 0, 150, 60), text: words(row.name) } },
                {
                  type: "shape" as const,
                  name: "Value",
                  props: { box: spot(150, 0, 150, 60), text: words(row.value) },
                },
              ],
            })),
    })),
  }
}

type Edit = {
  readonly row: number
  readonly layer: "Name" | "Value" | "row"
  readonly prop: "fills" | "hidden" | "text"
}
const edit: fc.Arbitrary<Edit> = fc.record({
  row: fc.nat(4),
  layer: fc.constantFrom("Name" as const, "Value" as const, "row" as const),
  prop: fc.constantFrom("fills" as const, "hidden" as const, "text" as const),
})

const named = (doom: Doom, parent: NodeId, name: string) =>
  childrenOf(doom, parent).find((child) => propOf(child, "name") === name)?.id

function target(doom: Doom, root: NodeId, base: Data, { row, layer }: Edit): NodeId | undefined {
  const picked = base.rows[row % base.rows.length]!
  const held = named(doom, named(doom, root, base.side)!, `Row: ${picked.name}`)!
  return layer === "row" ? held : named(doom, held, layer)
}

const handWrite = (node: NodeId, prop: Edit["prop"], doom: Doom): Write | undefined => {
  if (prop === "fills") return { node, prop, value: solid("accent3") }
  if (prop === "hidden") return { node, prop, value: true }
  const text = propOf(doom.nodes.get(node), "text")
  return text === undefined ? undefined : { node, prop, value: { ...text, chars: "Typed by hand" } }
}

const kept = (doom: Doom, write: Write) => {
  const value = propOf(doom.nodes.get(write.node), write.prop as "fills")
  if (write.prop === "text") return (value as unknown as { chars: string } | undefined)?.chars === "Typed by hand"
  return JSON.stringify(value) === JSON.stringify(write.value)
}

it("keeps every hand edit through a rebuild of the block, or reports the layer it dropped", () => {
  const seen = { kept: 0, dropped: 0 }
  fc.assert(
    fc.property(data, fc.array(edit, { minLength: 1, maxLength: 3 }), data, (base, edits, next) => {
      const placed = build(agentDeck(), { op: "paste", piece: board(base), parent: ids.slide, box: { x: 100, y: 100 } })
      const root = lastChild(placed, ids.slide).id
      const writes = new Map<string, Write>()
      for (const each of edits) {
        const node = target(placed, root, base, each)
        const write = node === undefined ? undefined : handWrite(node, each.prop, placed)
        if (write !== undefined) writes.set(`${write.node}/${write.prop}`, write)
      }
      const typed = land(placed, [...writes.values()], { author: person, once: "hand", measure, starts })
      if (isRefusal(typed)) throw new Error(JSON.stringify(typed))
      const rebuilt = intentWrites(
        typed.after,
        [{ op: "rebuild", target: root, base: board(base), next: board(next) }],
        {
          mint: minter("r"),
          placement,
          starts,
          measure,
        },
      )
      if ("refused" in rebuilt) throw new Error(JSON.stringify(rebuilt))
      for (const write of writes.values()) {
        if (rebuilt.droppedEdits.includes(write.node)) {
          expect(onDeck(rebuilt.after.nodes, write.node)).toBe(false)
          seen.dropped += 1
          continue
        }
        expect(onDeck(rebuilt.after.nodes, write.node), `${write.node} left without a report`).toBe(true)
        expect(kept(rebuilt.after, write), `${write.node}/${write.prop}`).toBe(true)
        seen.kept += 1
      }
    }),
    { numRuns: 120 },
  )
  expect(seen.kept).toBeGreaterThan(0)
  expect(seen.dropped).toBeGreaterThan(0)
})
