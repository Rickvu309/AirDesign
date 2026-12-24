import { expect, it } from "vitest"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { measure, spot, words } from "../testing/doom-fixtures-art.js"
import { starts } from "../testing/start-rules.js"
import { ids, person } from "../testing/sample-deck.js"
import { land } from "../history/index.js"
import type { TreeNode } from "../history/index.js"
import { childrenOf, isRefusal, propOf } from "../model/index.js"
import type { Doom, Write } from "../model/index.js"

const scale = (label: string, tick: string): TreeNode => ({
  type: "frame",
  name: "Scale",
  props: { box: spot(0, 0, 400, 200), origin: { block: "scale", props: { label } } },
  children: [{ type: "shape", name: "Tick 1", key: tick, props: { box: spot(0, 0, 200, 40), text: words(tick) } }],
})

function edited(doom: Doom, once: string, writes: readonly Write[]): Doom {
  const landing = land(doom, writes, { author: person, once, measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

function redrawnTick(base: TreeNode, next: TreeNode) {
  const doom = build(agentDeck(), { op: "paste", piece: base, parent: ids.slide, box: { x: 300, y: 200 } })
  const root = lastChild(doom, ids.slide).id
  const tick = childrenOf(doom, root)[0]!.id
  const typed = edited(doom, "typed", [{ node: tick, prop: "text", value: words("Our target") }])
  const after = edited(typed, "redrawn", compiled(typed, { op: "rebuild", target: root, base, next }, minter("r")))
  return childrenOf(after, root).map((child) => propOf(child, "text")?.chars)
}

it("draws a keyed layer fresh when the layer of its name stood for another thing", () => {
  expect(redrawnTick(scale("Demand", "30"), scale("Demand", "20"))).toEqual(["20"])
  expect(redrawnTick(scale("Demand", "30"), scale("Load", "30"))).toEqual(["Our target"])
})

it("keeps a hand edit on a keyed layer whose key only followed a rename", () => {
  expect(redrawnTick(scale("Demand", "Demand"), scale("Load", "Load"))).toEqual(["Our target"])
})
