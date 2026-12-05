import * as doom from "@airdesign/doom"

import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const contexts = [
  { name: "Catalogue", does: "Lists products and their prices" },
  { name: "Ordering", does: "Takes and tracks each order" },
  { name: "Shipping", does: "Books carriers for each parcel" },
  { name: "Carrier", does: "External DHL booking service" },
]
const relationships = [
  { upstream: "Catalogue", downstream: "Ordering", pattern: "customer-supplier" },
  { between: ["Ordering", "Shipping"], pattern: "partnership" },
  {
    upstream: "Carrier",
    downstream: "Shipping",
    pattern: "upstream-downstream",
    upstreamPatterns: ["open-host-service"],
    downstreamPattern: "anticorruption-layer",
  },
]

const mapScript = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "context-map", parent: "${slide}", ...${JSON.stringify({
    title: "Shipping translates the carrier's model at its own edge",
    subtitle: "Domain-driven design (DDD) map of an online shop's order flow",
    ...props,
  })} })`

const named = (end: doom.Doom, name: string) => looksOf(end).some(({ node }) => doom.propOf(node, "name") === name)

const contextMap: Scenario = {
  id: "context-map-shop-order-flow",
  prompt:
    "Draw a context map of our online shop's order flow. Catalogue lists products and prices and supplies Ordering as its customer. Ordering and Shipping work as partners. Shipping books parcels through DHL, an external carrier that offers an open host service; Shipping protects itself with an anticorruption layer.",
  theme: "consulting",
  script: (slide) => mapScript(slide, { contexts, relationships }),
  landed: (end) =>
    ["Catalogue", "Ordering", "Shipping", "Carrier", "Catalogue to Ordering", "Ordering and Shipping"].every((name) =>
      named(end, name),
    ) &&
    ["Customer-Supplier", "Partnership", "D ACL", "U OHS"].every((words) =>
      looksOf(end).some(({ text }) => text.includes(words)),
    ),
  wrong: (slide) =>
    mapScript(slide, {
      contexts,
      relationships: relationships.map((relationship) => {
        const ends = "between" in relationship ? relationship.between : [relationship.upstream, relationship.downstream]
        return { between: ends }
      }),
    }),
  reason: "tool",
}

export const contextMapRow = diagramRow(contextMap)
