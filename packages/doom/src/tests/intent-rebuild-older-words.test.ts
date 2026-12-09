import { describe, expect, it } from "vitest"
import type { Intent } from "../intents/index.js"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { type KpiProps, kpi } from "../testing/kpi-block.js"
import { measure, words } from "../testing/doom-fixtures-art.js"
import { starts } from "../testing/start-rules.js"
import { childrenOf, isRefusal, propOf } from "../model/index.js"
import type { Author, Doom, NodeId, Write } from "../model/index.js"
import { land, undo } from "../history/index.js"
import { agent, ids, person } from "../testing/sample-deck.js"

const older: KpiProps = { value: "42 m", label: "Revenue" }
const today: KpiProps = { value: "Current 42 m", label: "Revenue" }
const changed: KpiProps = { value: "Current 57 m", label: "Revenue" }

let edits = 0

function placed(props: KpiProps) {
  const doom = build(agentDeck(), { op: "paste", piece: kpi(props), parent: ids.slide, box: { x: 300, y: 200 } })
  return { doom, root: lastChild(doom, ids.slide).id }
}

const rebuild = (target: NodeId): Intent => ({ op: "rebuild", target, base: kpi(today), next: kpi(changed) })

function valueOf(doom: Doom, root: NodeId): NodeId {
  const figures = childrenOf(doom, root).find((child) => propOf(child, "name") === "Figures")!
  return childrenOf(doom, figures.id).find((child) => propOf(child, "name") === "Value")!.id
}

function landed(doom: Doom, writes: readonly Write[], author: Author = person) {
  const landing = land(doom, writes, { author, once: `older-${String((edits += 1))}`, measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing
}

const redraw = (doom: Doom, root: NodeId) => landed(doom, compiled(doom, rebuild(root), minter("r"))).after
const textOf = (doom: Doom, id: NodeId) => propOf(doom.nodes.get(id), "text")?.chars

describe("rebuild tells words a block printed in an older version from a person's edit", () => {
  it("follows the data on a label that still holds the words its block was placed with", () => {
    const { doom, root } = placed(older)
    const rebuilt = redraw(doom, root)
    expect(textOf(rebuilt, valueOf(rebuilt, root))).toBe("Current 57 m")
  })

  it("keeps words a person or an agent typed around the same number", () => {
    for (const [by, author] of [
      ["a person", person],
      ["an agent", agent("run-1")],
    ] as const) {
      const { doom, root } = placed(older)
      const value = valueOf(doom, root)
      const typed = landed(doom, [{ node: value, prop: "text", value: words("Now 42 m") }], author).after
      expect(textOf(redraw(typed, root), value), by).toBe("Now 42 m")
    }
  })

  it("is taken back in one undo step", () => {
    const { doom, root } = placed(older)
    const { edit, after } = landed(doom, compiled(doom, rebuild(root), minter("r")))
    const undone = undo(
      after,
      { step: { ...edit, rev: after.rev }, before: doom },
      {
        author: person,
        once: "undo",
        measure,
        owned: new Set(),
      },
    )
    if (isRefusal(undone)) throw new Error(JSON.stringify(undone))
    expect(textOf(undone.after, valueOf(undone.after, root))).toBe("42 m")
  })
})
