import * as doom from "@airdesign/doom"

import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const root = "Larkfield Bank root"
const groups = [{ name: "Security" }, { name: "Workloads" }]
const accounts = [
  { name: "Log Archive", group: "Security", kind: "shared", controls: [] },
  { name: "Loans live", group: "Workloads", kind: "workload", controls: ["Deny public buckets"] },
  { name: "Loans test", group: "Workloads", kind: "workload", controls: [] },
]
const guardrails = [
  { name: "Deny leaving the organization", scope: root },
  { name: "Region allow-list: eu-west-2", scope: "Workloads" },
]

const zoneScript = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "landing-zone", parent: "${slide}", ...${JSON.stringify({
    title: "Both loan accounts inherit the London region allow-list",
    subtitle: "Larkfield Bank in AWS Organizations: guardrails are service control policies (SCPs)",
    root,
    ...props,
  })} })`

const named = (end: doom.Doom, prefix: string) =>
  looksOf(end).filter(({ node }) => doom.propOf(node, "name")?.startsWith(prefix) === true)

const landingZone: Scenario = {
  id: "landing-zone-bank-guardrails",
  prompt:
    "Show how our bank's AWS accounts are governed. Under the organization root sit two organizational units: Security holds the shared Log Archive account, and Workloads holds the Loans live and Loans test accounts. The root denies leaving the organization, Workloads has a region allow-list of eu-west-2 only, and Loans live alone also denies public buckets.",
  theme: "technical",
  script: (slide) => zoneScript(slide, { groups, accounts, guardrails }),
  landed: (end) =>
    named(end, "Root: ").length >= 1 &&
    ["Security", "Workloads"].every((group) => named(end, `Group: ${group}`).length >= 1) &&
    named(end, "Account: ").filter(({ node }) => !/ (title|content)$/u.test(doom.propOf(node, "name") ?? "")).length ===
      accounts.length &&
    named(end, "Guardrail mark: ").length === 3 &&
    accounts.every(({ name }) =>
      looksOf(end).some(({ node }) => {
        const layer = doom.propOf(node, "name") ?? ""
        return /^(?:Hierarchy|Reach): /u.test(layer) && layer.endsWith(` to ${name}`)
      }),
    ),
  wrong: (slide) => zoneScript(slide, { groups, accounts }),
  reason: "tool",
}

export const landingZoneRow = diagramRow(landingZone)
