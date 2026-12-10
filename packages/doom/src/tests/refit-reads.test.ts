import { expect, it } from "vitest"
import { land, type Refit } from "../history/index.js"
import { compileIntents } from "../intents/index.js"
import { isRefusal, propOf, type Write } from "../model/index.js"
import { ids, person } from "../testing/sample-deck.js"
import { agentDeck, build, lastChild, minter } from "../testing/agent-fixtures.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { kpi } from "../testing/kpi-block.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

const placed = () => {
  const doom = build(agentDeck(), {
    op: "paste",
    piece: kpi({ value: "42", label: "Revenue" }),
    parent: ids.slide,
    box: { x: 300, y: 200 },
  })
  return { doom, root: lastChild(doom, ids.slide).id }
}

const sizingAgain: Refit = (_before, writes, after) =>
  writes.flatMap((write): Write[] => {
    const base = after.revs.get(write.node)?.get("sizing")
    if (write.prop !== "box" || base === undefined) return []
    return [{ node: write.node, prop: "sizing", value: { w: "fixed", h: "fixed", minW: 10 }, base }]
  })

it("reads a refit's writes against the deck the edit read, so the save never finds them newer than the server", () => {
  const { doom, root } = placed()
  const box = propOf(doom.nodes.get(root), "box")!
  const asked = [
    { node: root, prop: "box", value: { ...box, w: box.w + 40 } },
    { node: root, prop: "sizing", value: { w: "fixed", h: "fixed" } },
  ] as const
  const landed = land(doom, asked, { author: person, once: "drag", measure, starts, refit: sizingAgain })
  if (isRefusal(landed)) throw new Error(JSON.stringify(landed))
  expect(landed.edit.writes.filter((write) => write.base !== undefined && write.base > doom.rev)).toEqual([])
  const compiled = compileIntents(doom, [{ op: "update", target: root, box: { w: box.w + 80 } }], {
    author: person,
    once: "agent",
    mint: minter(),
    placement,
    starts,
    measure,
    refit: sizingAgain,
  })
  if (isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
  expect(compiled.edit.writes.filter((write) => write.base !== undefined && write.base > doom.rev)).toEqual([])
})
