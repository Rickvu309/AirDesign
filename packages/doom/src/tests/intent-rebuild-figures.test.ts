import { describe, expect, it } from "vitest"
import { land } from "../history/index.js"
import type { Intent } from "../intents/index.js"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { type KpiProps, kpi } from "../testing/kpi-block.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { starts } from "../testing/start-rules.js"
import { childrenOf, propOf, isRefusal } from "../model/index.js"
import type { Doom, NodeId, Write } from "../model/index.js"
import { ids, person } from "../testing/sample-deck.js"

function placed(props: KpiProps) {
  const doom = build(agentDeck(), { op: "paste", piece: kpi(props), parent: ids.slide, box: { x: 300, y: 200 } })
  return { doom, root: lastChild(doom, ids.slide).id }
}

const rebuild = (target: NodeId, base: KpiProps, next: KpiProps): Intent => ({
  op: "rebuild",
  target,
  base: kpi(base),
  next: kpi(next),
})

const value = (doom: Doom, root: NodeId) => {
  const figures = childrenOf(doom, root).find((child) => propOf(child, "name") === "Figures")!
  const found = childrenOf(doom, figures.id).find((child) => propOf(child, "name") === "Value")!
  return propOf(found, "text")?.chars
}

let edits = 0

function redraw(doom: Doom, intent: Intent): Doom {
  const writes: readonly Write[] = compiled(doom, intent, minter("r"))
  const landing = land(doom, writes, { author: person, once: `figure-${String((edits += 1))}`, measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

describe("rebuild tells a number printed another way from a person's edit", () => {
  for (const [saved, today, wanted] of [
    ["1.4", "1.40", "1.55"],
    ["13281", "13,281", "14,002"],
    ["51%", "51", "60"],
    ["0.878", "0.88", "0.98"],
  ] as const)
    it(`follows the data when a saved ${saved} is today's ${today}`, () => {
      const { doom, root } = placed({ value: saved, label: "Revenue" })
      const rebuilt = redraw(
        doom,
        rebuild(root, { value: today, label: "Revenue" }, { value: wanted, label: "Revenue" }),
      )
      expect(value(rebuilt, root)).toBe(wanted)
    })

  it("keeps a person's figure that rounds to another number", () => {
    const { doom, root } = placed({ value: "1.5", label: "Revenue" })
    const rebuilt = redraw(
      doom,
      rebuild(root, { value: "1.40", label: "Revenue" }, { value: "1.55", label: "Revenue" }),
    )
    expect(value(rebuilt, root)).toBe("1.5")
  })

  it("keeps a person's words that change the number", () => {
    const { doom, root } = placed({ value: "about 1.5", label: "Revenue" })
    const rebuilt = redraw(
      doom,
      rebuild(root, { value: "1.40", label: "Revenue" }, { value: "1.55", label: "Revenue" }),
    )
    expect(value(rebuilt, root)).toBe("about 1.5")
  })
})
