import { expect, it } from "vitest"
import type { Intent } from "../intents/index.js"
import { agentDeck, apply, build } from "../testing/agent-fixtures.js"
import { create, ids } from "../testing/sample-deck.js"
import { childrenOf, nodeId, propOf } from "../model/index.js"
import { starts } from "../testing/start-rules.js"

const startTitle = nodeId("t:50")
const withPlaceholder = () =>
  apply(agentDeck(), [
    ...create(startTitle, "shape", ids.slide),
    { node: startTitle, prop: "role", value: "title" },
    {
      node: startTitle,
      prop: "box",
      value: { x: 160, y: 240, w: 1600, h: 300, rotation: 0, flipH: false, flipV: false },
    },
    {
      node: startTitle,
      prop: "text",
      value: {
        chars: starts.title.chars,
        spans: [],
        paras: [{}],
        style: "bigNumber",
        resize: "fixed",
        alignV: "bottom",
      },
    },
  ])

it("fills the slide's title placeholder at the box and in the style the agent gave", () => {
  const before = withPlaceholder()
  const box = { x: 120, y: 80, w: 1200, h: 90 }
  const intent = { op: "insert", kind: "text", parent: ids.slide, textStyle: "display", text: "Q3 board update", box }
  const doom = build(before, intent as Intent)
  expect(childrenOf(doom, ids.slide)).toHaveLength(childrenOf(before, ids.slide).length)
  const filled = doom.nodes.get(startTitle)!
  expect(propOf(filled, "text")).toMatchObject({ chars: "Q3 board update", style: "display" })
  expect(propOf(filled, "box")).toMatchObject({ x: 120, y: 80, w: 1200 })
  expect(propOf(filled, "role")).toBe("title")
})
