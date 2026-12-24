import type { Paint } from "@airdesign/doom"
import { agentReadFixture } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { readForAgent } from "./agent-read.js"

const { apply, ids, richDeck } = agentReadFixture

const glow = {
  kind: "gradient",
  shape: "radial",
  angle: 0,
  stops: [
    { at: 0, color: { var: "background" }, opacity: 0.9 },
    { at: 1, color: { var: "background" }, opacity: 0 },
  ],
}

const read = (paint: object) =>
  readForAgent(apply(richDeck(), [{ node: ids.caption, prop: "fills", value: [paint as Paint] }]), [ids.slide])

it("tells an agent how each stop of a gradient fades", () => {
  expect(read(glow)).toContain("fill=radial(background>background)/opacities(0.9,0)")
})

it("tells an agent where an off-centre radial gradient sits", () => {
  expect(read({ ...glow, center: { x: 0.3, y: 0.2 }, radius: { x: 0.5, y: 0.25 } })).toContain(
    "fill=radial(background>background)/opacities(0.9,0)/center(0.3,0.2)/radius(0.5,0.25)",
  )
})
