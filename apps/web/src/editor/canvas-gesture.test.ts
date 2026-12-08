import { describe, expect, it } from "vitest"
import * as doom from "@airdesign/doom"
import { rebased, recopied } from "./canvas-gestures/index"
import { movedBy } from "./canvas-gestures/index"
import { grow, landed, paint, spot } from "./testing/doom-fixtures"
import { transformedBy } from "./canvas-gestures/index"

const size = { w: 1920, h: 1080 }

describe("a gesture that an agent edit overtakes", () => {
  const pressed = grow([{ type: "shape", name: "a", props: { box: spot(100, 100, 200, 100), fills: paint } }])
  const a = pressed.ids.a!
  const slide = pressed.slides[0]!
  const agentBox = spot(120, 140, 300, 150, 30)
  const resized = landed(pressed.view, [{ node: a, prop: "box", value: agentBox }])
  const moving = (view: typeof pressed.view) => {
    const base = rebased(pressed, view, slide, pressed.measure)
    return movedBy({ ...base, ids: [a], by: { x: 50, y: 0 }, snap: false, lockAxis: false, scale: 1, size })
  }

  it("moves the agent's box instead of writing back the pressed size and rotation", () => {
    expect(moving(resized).writes).toEqual([{ node: a, prop: "box", value: { ...agentBox, x: 170 } }])
  })

  it("resizes from the agent's box, changing only the dragged edge", () => {
    const widened = landed(pressed.view, [{ node: a, prop: "box", value: spot(100, 100, 300, 100) }])
    const base = rebased(pressed, widened, slide, pressed.measure)
    const { writes } = transformedBy({
      ...base,
      ids: [a],
      grip: "right",
      origin: { x: 300, y: 150 },
      at: { x: 350, y: 150 },
      keepRatio: false,
      fromCenter: false,
      snapAngle: false,
      snap: false,
      scale: 1,
      size,
    })
    expect(writes.find((write) => write.prop === "box")?.value).toEqual(spot(100, 100, 350, 100))
  })

  it("writes nothing for a layer deleted during the drag", () => {
    expect(moving(landed(pressed.view, [{ node: a, prop: "parent", value: null }])).writes).toEqual([])
  })

  it("keeps the pressed base while the deck has not changed", () => {
    expect(rebased(pressed, pressed.view, slide, pressed.measure).geometry).toBe(pressed.geometry)
  })
})

describe("an Alt-drag copy that an agent edit overtakes", () => {
  const pressed = grow([{ type: "shape", name: "a", props: { box: spot(100, 100, 200, 100), fills: paint } }])
  const a = pressed.ids.a!
  let counter = 0
  const mint = () => doom.nodeId(`test:${String((counter += 1))}`)
  const copies = doom.duplicateWrites(pressed.view, [a], mint)
  const agentFills = [{ kind: "solid", color: { var: "accent2" } }] as const

  it("copies the layer as the agent left it, keeping the copy's id", () => {
    const now = landed(pressed.view, [{ node: a, prop: "fills", value: agentFills }])
    const next = recopied(copies, now, [a], mint)
    expect(next?.roots).toEqual(copies.roots)
    const copy = copies.roots[0]!
    expect(next?.writes.find((write) => write.node === copy && write.prop === "fills")?.value).toEqual(agentFills)
  })

  it("copies nothing when the agent deleted the layer", () => {
    const now = landed(pressed.view, [{ node: a, prop: "parent", value: null }])
    expect(recopied(copies, now, [a], mint)?.writes).toEqual([])
  })

  it("copies nothing until Alt is held", () => {
    expect(recopied(null, pressed.view, [a], mint)).toBeNull()
  })
})
