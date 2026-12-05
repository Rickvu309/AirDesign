import type { Scenario } from "./suite-architecture.js"
import { depthOf, placedOf } from "./suite-container-view.js"

const componentViewPrompt =
  "Draw a component diagram of the Billing service that shows how an invoice request is handled. Inside the Billing service, the Invoice intake (Spring Web) accepts requests from the Accounts app, a React container outside the service, over HTTPS and provides the interface Invoices. It calls the Tax check (Spring bean), which calls the Invoice totals (Spring bean), which calls the Invoice store (Spring Data). The Invoice store requires the interface Storage and saves invoices in the Invoice database, a PostgreSQL container outside the service, over SQL. Mark the service boundary."

const billing = {
  finding: "Every invoice is taxed before it is saved",
  zones: [{ name: "Billing service", icon: "", technology: "Spring Boot" }],
  elements: [
    {
      name: "Tax check",
      layer: "Billing service",
      type: "Component",
      technology: "Spring bean",
      does: "Checks tax",
    },
    {
      name: "Invoice intake",
      layer: "Billing service",
      type: "Component",
      technology: "Spring Web",
      does: "Accepts requests",
      provides: "Invoices",
    },
    {
      name: "Invoice totals",
      layer: "Billing service",
      type: "Component",
      technology: "Spring bean",
      does: "Adds totals",
    },
    {
      name: "Invoice store",
      layer: "Billing service",
      type: "Component",
      technology: "Spring Data",
      does: "Saves invoices",
      requires: "Storage",
    },
    {
      name: "Accounts app",
      layer: "",
      type: "Container",
      technology: "React",
      does: "Requests invoices",
      icon: "tech/react",
    },
    {
      name: "Invoice database",
      layer: "",
      type: "Container",
      technology: "PostgreSQL",
      does: "Holds invoices",
      icon: "tech/postgresql",
    },
  ],
  links: [
    { from: "Accounts app", to: "Invoice intake", says: "Requests invoices", over: "HTTPS" },
    { from: "Invoice intake", to: "Tax check", says: "Checks tax", over: "Method call" },
    { from: "Tax check", to: "Invoice totals", says: "Adds totals", over: "Method call" },
    { from: "Invoice totals", to: "Invoice store", says: "Saves invoices", over: "Method call" },
    { from: "Invoice store", to: "Invoice database", says: "Saves invoices", over: "SQL" },
  ],
}

const componentViewScript = (slide: string) => `
const v = variables({})
const view = insert({ kind: "block", block: "component-view", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(billing)} })
const { w, h } = get({ target: view }).box
move({ targets: [view], box: { x: v["layout.margin.side"] + (v["layout.region.body.w"] - w) / 2, y: v["layout.region.body.y"] + (v["layout.region.body.h"] - h) / 2 } })
void 0`

export const componentView: Scenario = {
  id: "architecture-component-view",
  prompt: componentViewPrompt,
  theme: "technical",
  script: componentViewScript,
  landed: (end) => {
    const placed = placedOf(end)
    const icons = placed.filter(({ icon }) => icon)
    const labels = placed.filter(({ line, text }) => line && text !== "")
    const components = placed.filter(({ text }) => text.includes("[Component:"))
    return (
      icons.length === 2 &&
      icons.every(({ node }) => depthOf(end, node.id) === 0) &&
      components.length === 4 &&
      components.every(({ node }) => depthOf(end, node.id) === 1) &&
      placed.some(({ text }) => text.includes("Provides: Invoices")) &&
      placed.some(({ text }) => text.includes("Requires: Storage")) &&
      ["[HTTPS]", "[Method call]", "[SQL]"].every((protocol) => labels.some(({ text }) => text.includes(protocol)))
    )
  },
  wrong: (_, script) => script.replace('"provides":"Invoices"', '"provides":""'),
  reason: "tool",
}
