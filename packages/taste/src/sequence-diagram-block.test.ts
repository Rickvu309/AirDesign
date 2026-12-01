import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "./index.js"
import { layersOf } from "./testing/layers.js"
import { sequenceDiagram } from "./testing/measures/sequence-diagram.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const draw = (props: object = {}) => block("sequence-diagram", props, { theme, size })

it("orders horizontal exchanges and draws the three UML message kinds", () => {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [draw()] }] })
  const nodes = [...grown.doom.nodes.values()].filter((node) => doom.propOf(node, "name")?.startsWith("Message: "))
  expect(
    nodes.map((node) => {
      const line = doom.propOf(node, "geometry")
      return [line?.kind === "line" && line.arrows[1], doom.propOf(node, "stroke")?.dash]
    }),
  ).toEqual([
    ["triangle", "solid"],
    ["triangle", "solid"],
    ["arrow", "dash"],
    ["arrow", "solid"],
  ])
  const layers = layersOf("sequence-diagram", theme, formats[0]!)
  expect(sequenceDiagram["sequence-diagram-horizontal-messages"](layers)).toEqual([100])
  expect(sequenceDiagram["sequence-diagram-participants"](layers)).toEqual([3])
  expect(sequenceDiagram["sequence-diagram-messages"](layers)).toEqual([4])
})

it("fits five participants and ten messages and accepts one exchange without a reply", () => {
  const participants = ["Resident", "Permit portal", "Payment service", "Planning team", "Records"]
  const messages = Array.from({ length: 10 }, (_, at) => ({
    from: participants[at % 4]!,
    to: participants[(at % 4) + 1]!,
    label: "Confirm payment",
    kind: "call",
  }))
  expect(() => draw({ participants, messages })).not.toThrow()
  expect(() => draw({ participants: ["A", "B"], messages: [{ from: "A", to: "B", label: "Send" }] })).not.toThrow()
  expect(() => draw({ participants, messages: [...messages, messages[0]] })).toThrow(/messages.*smaller scenario/i)
  expect(() => draw({ participants: [...participants, "Bank"], messages })).toThrow(/participants.*smaller scenario/i)
})

it("refuses missing actors and draws an explicitly external endpoint", () => {
  const participants = ["Portal", "Registry"]
  const message = { from: "Resident", to: "Portal", label: "Submit form" }
  expect(() => draw({ participants, messages: [message] })).toThrow(/messages.*Resident.*external/i)
  expect(() => draw({ participants, messages: [{ ...message, from: "external" }] })).not.toThrow()
})
