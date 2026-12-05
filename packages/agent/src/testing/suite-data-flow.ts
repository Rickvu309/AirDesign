import * as doom from "@airdesign/doom"
import type { Scenario } from "./suite-architecture.js"

export const dataFlow: Scenario = {
  id: "data-flow-order-fulfilment",
  prompt:
    "Draw how our warehouse orders become pick lists. Customer sends an Order form to process 1, Take order. Take order sends Line items to process 2, Fulfil, which sends a Pick list to Warehouse. Expand process 2 as 2.1 Hold units and 2.2 List picks. Hold units receives the same Line items, records a Stock hold in Stock ledger, and sends Held units to List picks. Keep the Pick list output to Warehouse at the child level.",
  theme: "technical",
  script: (slide) => {
    const props = {
      heading: "Orders reserve stock and produce pick lists",
      expand: "Fulfil",
      elements: [
        { name: "Customer", layer: "parent", type: "entity" },
        { name: "Take order", layer: "parent", type: "process", number: "1" },
        { name: "Fulfil", layer: "parent", type: "process", number: "2" },
        { name: "Warehouse", layer: "parent", type: "entity" },
        { name: "Hold units", layer: "child", type: "process", number: "2.1" },
        { name: "List picks", layer: "child", type: "process", number: "2.2" },
        { name: "Stock ledger", layer: "child", type: "store" },
      ],
      links: [
        { from: "Customer", to: "Take order", says: "Order form" },
        { from: "Take order", to: "Fulfil", says: "Line items" },
        { from: "Fulfil", to: "Warehouse", says: "Pick list" },
      ],
      childLinks: [
        { from: "Take order", to: "Hold units", says: "Line items" },
        { from: "Hold units", to: "List picks", says: "Held units" },
        { from: "Hold units", to: "Stock ledger", says: "Stock hold" },
        { from: "List picks", to: "Warehouse", says: "Pick list" },
      ],
    }
    return `const v = variables({})
insert({ kind: "block", block: "data-flow", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`
  },
  landed: (end) => {
    const drawn = [...end.nodes.values()].filter(({ id }) => doom.onDeck(end.nodes, id))
    const words = drawn.map((node) => doom.propOf(node, "text")?.chars.replace(/\s+/gu, " "))
    return (
      ["Line items", "Pick list"].every((payload) => words.filter((text) => text === payload).length === 2) &&
      drawn.filter((node) => doom.propOf(node, "geometry")?.kind === "ellipse").length === 4 &&
      words.includes("2.1 Hold units") &&
      words.includes("2.2 List picks") &&
      drawn.some((node) => doom.propOf(node, "name") === "Store: Stock ledger")
    )
  },
  wrong: (_, reference) =>
    reference.replace('"to":"Hold units","says":"Line items"', '"to":"Hold units","says":"Order form"'),
  reason: "tool",
}
