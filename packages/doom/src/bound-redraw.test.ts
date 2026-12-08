import { expect, it } from "vitest"
import { staleBindings } from "./bound.js"
import { deckOf } from "./deck-of.js"
import { propOf } from "./doom-walk.js"
import type { Doom, Write } from "./doom.js"
import type { Intent } from "./intent-read.js"
import { land } from "./land.js"
import type { NodeId } from "./ids.js"
import type { Paint } from "./paint.js"
import { isRefusal } from "./refusal.js"
import { ids, person, theme } from "./sample-deck.js"
import { agentDeck, build, compiled, lastChild, minter } from "./testing/agent-fixtures.js"
import { measure } from "./testing/doom-fixtures-art.js"
import { kpi } from "./testing/kpi-block.js"
import { restyledFont, variables } from "./testing/placement-rules.js"
import { starts } from "./testing/start-rules.js"
import type { Theme } from "./theme.js"

const restyled: Theme = { ...theme(), fonts: { heading: restyledFont, body: "Inter" } }
let edits = 0

function landed(doom: Doom, writes: readonly Write[]) {
  const landing = land(doom, writes, {
    author: person,
    once: `redraw-${String((edits += 1))}`,
    measure,
    starts,
    variables,
  })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing
}

const stale = (doom: Doom) => staleBindings(doom, variables(deckOf(doom).theme, deckOf(doom).size))
const boundOf = (doom: Doom, node: NodeId) => propOf(doom.nodes.get(node), "bound")

it("keeps a field bound when a data change redraws it with another value, so it still follows the style", () => {
  const piece = (at: number, label: string) => {
    const tree = kpi({ value: "42", label })
    return {
      ...tree,
      props: {
        ...tree.props,
        fills: [
          {
            kind: "gradient",
            shape: "linear",
            angle: 0,
            stops: [
              { at, color: { var: "accent1" } },
              { at: 1, color: { var: "background" } },
            ],
          },
        ] satisfies readonly Paint[],
        bound: { "fills.0.stops.0.at": "part.card.fade" },
      },
    }
  }
  const placed = build(agentDeck(), { op: "paste", piece: piece(0.5, "Revenue"), parent: ids.slide })
  const root = lastChild(placed, ids.slide).id

  const rebuild: Intent = {
    op: "rebuild",
    target: root,
    base: piece(0.5, "Revenue"),
    next: piece(0.6, "Net revenue"),
  }
  const { after: rebuilt } = landed(placed, compiled(placed, rebuild, minter("r")))
  expect(boundOf(rebuilt, root)).toEqual({ "fills.0.stops.0.at": "part.card.fade" })
  expect(propOf(rebuilt.nodes.get(root), "fills")).toEqual(piece(0.5, "Net revenue").props.fills)
  expect(stale(rebuilt)).toEqual([])

  const { after: switched } = landed(rebuilt, [{ node: ids.deck, prop: "theme", value: restyled }])
  expect(propOf(switched.nodes.get(root), "fills")).toEqual(piece(0.8, "Net revenue").props.fills)
  expect(stale(switched)).toEqual([])
})
