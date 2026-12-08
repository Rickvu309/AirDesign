import { describe, expect, it } from "vitest"
import type { Intent } from "../intents/intent-read.js"
import { agentDeck, build, compiled, lastChild } from "../testing/agent-fixtures.js"
import { more, richDeck } from "../testing/rich-deck.js"
import type { Doom } from "../model/doom.js"
import { ids } from "../testing/sample-deck.js"
import { propOf } from "../model/doom-walk.js"
import { invert } from "../history/invert.js"
import { step } from "../testing/invert-edit.js"

const slide = ids.slide
const set = (target: string, look: Record<string, unknown>): Intent => ({ op: "update", target, ...look }) as Intent

describe("a pack icon's paint", () => {
  it("makes a pack icon in its own colours, with no paint and no weight of its own", () => {
    const made = lastChild(
      build(agentDeck(), {
        op: "insert",
        kind: "icon",
        parent: slide,
        icon: "aws/lambda",
        box: { x: 0, y: 0, w: 96, h: 96 },
      }),
      slide,
    )
    expect(propOf(made, "geometry")).toEqual({ kind: "icon", name: "aws/lambda" })
    expect(propOf(made, "strokes")).toBeUndefined()
    expect(propOf(made, "stroke")).toBeUndefined()
  })

  it("paints a pack icon in one colour only when the insert names it", () => {
    const made = lastChild(
      build(agentDeck(), { op: "insert", kind: "icon", parent: slide, icon: "aws/lambda", stroke: "accent5" }),
      slide,
    )
    expect(propOf(made, "strokes")).toEqual([{ kind: "solid", color: { var: "accent5" } }])
  })

  it("colours a pack icon and returns it to its own colours, each one undo step", () => {
    const pack = build(richDeck(), set(more.icon, { icon: "aws/lambda" }))
    const strokesOf = (doom: Doom) => propOf(doom.nodes.get(more.icon)!, "strokes") ?? []
    const colour = step(pack, compiled(pack, set(more.icon, { stroke: "accent5" })))
    expect(strokesOf(colour.after)).toEqual([{ kind: "solid", color: { var: "accent5" } }])
    const original = step(colour.after, compiled(colour.after, set(more.icon, { stroke: "none" })))
    expect(strokesOf(original.after)).toEqual([])
    const undone = step(original.after, invert(original.before, original.after, original.edit))
    expect(strokesOf(undone.after)).toEqual([{ kind: "solid", color: { var: "accent5" } }])
    const redone = step(undone.after, invert(undone.before, undone.after, undone.edit))
    expect(strokesOf(redone.after)).toEqual([])
    const plain = step(colour.after, invert(colour.before, colour.after, colour.edit))
    expect(strokesOf(plain.after)).toEqual([])
  })

  it("gives an icon moved between Lucide and a pack that family's own paint, unless the change names one", () => {
    const strokesOf = (doom: Doom) => propOf(doom.nodes.get(more.icon)!, "strokes") ?? []
    const pack = build(richDeck(), set(more.icon, { icon: "aws/lambda" }))
    expect(strokesOf(pack)).toEqual([])
    const back = build(pack, set(more.icon, { icon: "star" }))
    expect(strokesOf(back)).toEqual([{ kind: "solid", color: { var: "accent1" } }])
    expect(propOf(back.nodes.get(more.icon)!, "stroke")?.weight).toBeGreaterThan(0)
    const named = build(richDeck(), set(more.icon, { icon: "tech/redis", stroke: "accent2" }))
    expect(strokesOf(named)).toEqual([{ kind: "solid", color: { var: "accent2" } }])
    const within = build(named, set(more.icon, { icon: "aws/elb" }))
    expect(strokesOf(within)).toEqual([{ kind: "solid", color: { var: "accent2" } }])
  })
})
