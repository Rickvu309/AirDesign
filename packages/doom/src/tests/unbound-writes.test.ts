import { expect, it } from "vitest"
import { propOf } from "../model/doom-walk.js"
import type { Write } from "../model/doom.js"
import { land } from "../history/land.js"
import { isRefusal } from "../model/refusal.js"
import { ids, person } from "../testing/sample-deck.js"
import { agentDeck } from "../testing/agent-fixtures.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { variables } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

it("drops a binding the same edit gives an unbound layer when a later write sets that field by hand", () => {
  const writes: Write[] = [
    { node: ids.card, prop: "radius", value: 16 },
    { node: ids.card, prop: "bound", value: { radius: "radius.card" } },
    { node: ids.card, prop: "radius", value: 10 },
  ]
  const landing = land(agentDeck(), writes, { author: person, once: "bind-then-set", measure, starts, variables })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  expect(landing.edit.writes).toEqual([...writes, { node: ids.card, prop: "bound", value: null }])
  const card = landing.after.nodes.get(ids.card)
  expect(propOf(card, "bound")).toBeUndefined()
  expect(propOf(card, "radius")).toBe(10)
})
