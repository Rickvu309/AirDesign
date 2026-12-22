import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { sequenceDiagram } from "./testing/measure.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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
  for (const count of [5, 6])
    for (const style of styles)
      expect(() =>
        block("sequence-diagram", { participants, messages: messages.slice(0, count) }, { theme: style.theme, size }),
      ).not.toThrow()
  expect(notedDraw("sequence-diagram", {}).notes).toEqual([])
  const six = notedDraw("sequence-diagram", { participants: [...participants, "Bank"], messages: messages.slice(0, 5) })
  expect(six).toMatchObject({ refused: undefined, problems: [] })
  expect(six.notes).toEqual([
    { field: "participants", code: "block-count", note: expect.stringMatching(/6 participants.*smaller scenario/) },
  ])
  const long = notedDraw("sequence-diagram", { participants, messages: [...messages, ...messages.slice(0, 4)] })
  expect(long.notes).toEqual([
    { field: "messages", code: "block-count", note: expect.stringMatching(/14 messages.*smaller scenario/) },
  ])
  expect(long.refused).toMatch(/^box: .*px of height/)
})

it("refuses missing actors and draws an explicitly external endpoint", () => {
  const participants = ["Portal", "Registry"]
  const message = { from: "Resident", to: "Portal", label: "Submit form" }
  expect(() => draw({ participants, messages: [message] })).toThrow(/messages.*Resident.*external/i)
  expect(() => draw({ participants, messages: [{ ...message, from: "external" }] })).not.toThrow()
})

it("spends the body: 72-high heads with 32 names, messages 120 apart and lifelines to the bottom", () => {
  const house = styles.find(({ id }) => id === "house")!.theme
  const layers = layersOf("sequence-diagram", house, formats[0]!)
  const heads = layers.filter(({ name }) => /^Lifeline: .* head$/u.test(name))
  expect(heads.map(({ box }) => box.h)).toEqual([72, 72, 72])
  expect(layers.filter(({ name }) => /^Lifeline: .* head label$/u.test(name)).map(({ fontSize }) => fontSize)).toEqual([
    32, 32, 32,
  ])
  const ys = layers
    .filter(({ name }) => name.startsWith("Message: "))
    .map(({ box }) => box.y + box.h / 2)
    .toSorted((a, b) => a - b)
  for (const [at, y] of ys.slice(1).entries()) expect(y - ys[at]!).toBeGreaterThanOrEqual(120)
  const block = layers.find(({ name }) => name === "Sequence diagram")!.box
  const stems = layers.filter(({ name }) => name.endsWith(" stem"))
  for (const { box } of stems) expect(box.y + box.h).toBeGreaterThanOrEqual(block.y + block.h - 1)
  expect(block.h).toBeGreaterThanOrEqual(660)
})
