import * as doom from "@airdesign/doom"

import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const insurerDomains = [
  {
    name: "Sales",
    capabilities: [
      { name: "Sell policies", subcapabilities: ["Quote premiums", "Bind cover"], status: "Maintain" },
      { name: "Manage brokers", subcapabilities: ["Pay commission", "Train brokers"], status: "Retire" },
    ],
  },
  {
    name: "Claims",
    capabilities: [
      { name: "Handle claims", subcapabilities: ["Register claims", "Settle claims"], status: "Invest" },
      { name: "Fight fraud", subcapabilities: ["Flag suspect claims", "Recover losses"], status: "Invest" },
    ],
  },
  {
    name: "Finance",
    capabilities: [{ name: "Price risk", subcapabilities: ["Model losses", "Set reserves"], status: "Unassessed" }],
  },
]
const insurerStatus = {
  dimension: "Investment priority",
  categories: [
    { name: "Invest", tone: "positive" },
    { name: "Maintain", tone: "neutral" },
    { name: "Retire", tone: "negative" },
    { name: "Unassessed", tone: "caution" },
  ],
}

const mapScript = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "capability-map", parent: "${slide}", ...${JSON.stringify({
    title: "Claims abilities need the insurer's investment",
    subtitle: "Home insurer capabilities in three domains, by investment priority (illustrative)",
    ...props,
  })} })`

const named = (end: doom.Doom, prefix: string) =>
  looksOf(end).filter(({ node }) => doom.propOf(node, "name")?.startsWith(prefix) === true)

const capabilityMap: Scenario = {
  id: "capability-map-insurer-investment",
  prompt:
    "Map what our home insurer can do in three domains. Sales sells policies (quote premiums, bind cover) and manages brokers (pay commission, train brokers). Claims handles claims (register and settle claims) and fights fraud (flag suspect claims, recover losses). Finance prices risk (model losses, set reserves). Mark each capability Invest, Maintain, Retire or Unassessed: invest in both claims capabilities, retire broker management, and we have not assessed risk pricing yet.",
  theme: "technical",
  script: (slide) => mapScript(slide, { domains: insurerDomains, status: insurerStatus }),
  landed: (end) =>
    ["Sales", "Claims", "Finance"].every((domain) =>
      named(end, "Domain: ").some(({ node }) => doom.propOf(node, "name") === `Domain: ${domain}`),
    ) &&
    named(end, "Capability: ").length === 5 &&
    named(end, "Subcapability: ").length === 10 &&
    named(end, "Status: ").length === 5 &&
    ["Invest", "Maintain", "Retire", "Unassessed"].every((words) => looksOf(end).some(({ text }) => text === words)),
  wrong: (slide) =>
    mapScript(slide, {
      capabilities: insurerDomains.flatMap(({ capabilities }) => capabilities.map(({ name }) => name)),
    }),
  reason: "tool",
}

export const capabilityMapRow = diagramRow(capabilityMap)
