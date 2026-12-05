import * as doom from "@airdesign/doom"

import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const governance = "Governance"
const platform = "Data platform"
const elements = [
  { name: "Shipments log", layer: "Logistics domain", type: "source", technology: "Amazon RDS", does: "" },
  { name: "Shipments", layer: "Logistics domain", type: "product", technology: "", does: "" },
  { name: "Ticket history", layer: "Support domain", type: "source", technology: "Zendesk", does: "" },
  { name: "Tickets", layer: "Support domain", type: "product", technology: "", does: "" },
  { name: "Catalogue", layer: governance, type: "catalogue", technology: "AWS Glue Data Catalog", does: "" },
  { name: "Access rules", layer: governance, type: "governance", technology: "AWS Lake Formation", does: "" },
  { name: "Storage", layer: platform, type: "platform", technology: "Amazon S3", does: "" },
  { name: "Delay forecasts", layer: "Planning domain", type: "consumer", technology: "Amazon SageMaker", does: "" },
]
const zones = ["Logistics domain", governance, "Support domain", platform, "Planning domain"].map((name) => ({
  name,
  icon: "",
}))
const products = [
  { name: "Shipments", owner: "Logistics team", port: "Athena table" },
  { name: "Tickets", owner: "Support team", port: "Tickets API" },
]
const consumers = [{ name: "Delay forecasts", owner: "Planning team" }]
const links = [
  { from: "Shipments", to: "Catalogue", over: "registers" },
  { from: "Tickets", to: "Catalogue", over: "registers" },
  { from: "Shipments", to: "Delay forecasts", over: "Athena table" },
]

const meshScript = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "data-mesh", parent: "${slide}", ...${JSON.stringify({
    title: "Planning reads Shipments only through its Athena table",
    subtitle: "A parcel carrier's Logistics and Support domains on AWS, each owning one data product",
    ...props,
  })} })`

const named = (end: doom.Doom, name: string) => looksOf(end).filter(({ node }) => doom.propOf(node, "name") === name)

const dataMesh: Scenario = {
  id: "data-mesh-carrier-products",
  prompt:
    "Draw our data mesh on AWS. The Logistics domain builds the Shipments data product from its Amazon RDS shipments log; the Logistics team owns it and publishes it as an Athena table. The Support domain builds Tickets from its Zendesk ticket history; the Support team owns it and serves it through the Tickets API. Both register in the AWS Glue Data Catalog, governed by AWS Lake Formation, on an Amazon S3 data platform. The Planning team's delay forecasts in Amazon SageMaker read the Shipments table.",
  theme: "technical",
  script: (slide) => meshScript(slide, { elements, zones, products, consumers, links }),
  landed: (end) =>
    ["Shipments registers", "Tickets registers", "Shipments port to Delay forecasts"].every(
      (name) => named(end, name).length === 1,
    ) && ["Shipments port", "Tickets port"].every((name) => named(end, name).length === 1),
  wrong: (slide) =>
    meshScript(slide, {
      elements: elements.map((part) => ({ ...part, type: part.type === "source" ? "product" : part.type })),
      zones,
      links: links.slice(0, 2),
    }),
  reason: "tool",
}

export const dataMeshRow = diagramRow(dataMesh)
