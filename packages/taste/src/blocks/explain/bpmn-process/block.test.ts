import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, formats, lineProblems, problemRules, styles } from "../../../index.js"
import { bpmnProcess } from "./block.js"

const estimate = doom.measureWith({})
const deck = { theme: styles[0]!.theme, size: formats[0]!.size }

it("refuses a process with no message flow and points to simpler blocks", () => {
  expect(() => block("bpmn-process", { messages: [] }, deck)).toThrow(
    expect.objectContaining({
      name: "Error",
      field: "messages",
      message: expect.stringMatching(/message flow.*swimlane-flow.*flowchart/),
    }),
  )
})

it("refuses an unsupported event stage and a message inside a pool", () => {
  const nodes = [{ name: "Wait", pool: "Store", kind: "timer end", column: "1" }]
  expect(() => block("bpmn-process", { nodes }, deck)).toThrow(/timer end.*not a supported BPMN event/)
  expect(() =>
    block("bpmn-process", { messages: [{ from: "Request payment", to: "Ship order", label: "Payment" }] }, deck),
  ).toThrow(/different pools/)
})

it.each(styles.flatMap(({ id, theme }) => formats.map(({ name, size }) => ({ id, theme, name, size }))))(
  "draws a BPMN collaboration without layout or line faults at its smallest and default size in $id / $name",
  ({ theme, size }) => {
    for (const room of [{ w: 1152, h: 600 }, undefined]) {
      const { doom: fold, slides } = doom.doomFromTree({
        theme,
        size,
        slides: [{ children: [block("bpmn-process", {}, { theme, size, ...(room && { room }) })] }],
      })
      const layers = doom.resolveSlide(fold, slides[0]!, estimate)
      if (room !== undefined) expect(layers[0]?.box.h).toBe(600)
      expect(lineProblems(fold, layers, "all")).toEqual([])
      expect(doom.layoutProblems(fold, slides, estimate, problemRules)).toEqual([])
    }
  },
)

it("routes a two-line message label and a reply to a black-box pool boundary", () => {
  const { pools, nodes, flows } = bpmnProcess.props
  const store = nodes.default
    .filter((node) => node.pool === "Store")
    .map((node) => (node.name === "Receive decision" ? { ...node, kind: "message catch", label: "Answered" } : node))
  const names = new Set(store.map(({ name }) => name))
  const tree = block(
    "bpmn-process",
    {
      pools: pools.default,
      nodes: store,
      flows: flows.default.filter(({ from, to }) => names.has(from) && names.has(to)),
      path: bpmnProcess.props.path.default.filter((name) => names.has(name)),
      messages: [
        { from: "Request payment", to: "Bank", label: "Card payment request" },
        { from: "Bank", to: "Receive decision", label: "Approve or decline" },
      ],
    },
    deck,
  )
  const { doom: fold, slides } = doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] })
  const slide = slides[0]!
  const layers = doom.resolveSlide(fold, slide, estimate)
  expect(lineProblems(fold, layers, "all")).toEqual([])
  expect(doom.layoutProblems(fold, slides, estimate, problemRules)).toEqual([])
  const routes = [...fold.nodes.values()].filter((node) => /^Message: \d$/u.test(doom.propOf(node, "name") ?? ""))
  expect(routes.map((node) => doom.propOf(node, "geometry"))).toEqual([
    expect.objectContaining({ kind: "line", arrows: ["none", "arrow"], route: "straight" }),
    expect.objectContaining({ kind: "line", arrows: ["none", "arrow"], route: "straight" }),
  ])
  expect(routes.map((node) => doom.propOf(node, "stroke")?.dash)).toEqual(["dash", "dash"])
})

it("lights both halves of the sample claim: shipping on approval and the bank settling at day end", () => {
  const tree = block("bpmn-process", {}, deck)
  const { doom: fold } = doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] })
  const lit = [...fold.nodes.values()]
    .filter((node) => (doom.propOf(node, "name") ?? "").startsWith("Sequence: "))
    .filter((node) => doom.propOf(node, "strokes")?.some((paint) => JSON.stringify(paint).includes("accent1")))
    .map((node) => doom.propOf(node, "name"))
  expect(lit).toEqual([
    "Sequence: Order placed → Request payment",
    "Sequence: Request payment → Receive decision",
    "Sequence: Receive decision → Card approved?",
    "Sequence: Card approved? → Ship order",
    "Sequence: Ship order → Shipped",
    "Sequence: End of day → Settle funds",
    "Sequence: Settle funds → Settled",
  ])
})
