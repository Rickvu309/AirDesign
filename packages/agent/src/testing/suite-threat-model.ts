import * as doom from "@airdesign/doom"
import type { Scenario } from "./suite-architecture.js"

export const threatModel: Scenario = {
  id: "threat-model-payment-webhook",
  prompt:
    "Threat model our payments path. The Mobile app (public internet) sends a Checkout request to process 1.0 Checkout inside the Payments network. Checkout sends a Charge order to 2.0 Payments. Payments sends a Charge request to the Payment provider on the internet, which calls back with a Payment webhook. Payments sends a Paid order to 3.0 Fulfilment, which writes an Order row to the Order records store. Pin four STRIDE threats: card data exposed on the Checkout request (mitigate by encrypting it in transit), a forged Payment webhook (verify its signature), bots flooding Checkout (rate limit per device), and edits to Order records with no audit trail, which has no mitigation yet.",
  theme: "technical",
  script: (slide) => {
    const props = {
      heading: "Only the threat to Order records still lacks a mitigation",
      zones: [{ name: "Public internet" }, { name: "Payments network" }],
      elements: [
        { name: "Mobile app", type: "entity", zone: "Public internet" },
        { name: "Payment provider", type: "entity", zone: "Public internet" },
        { name: "Checkout", type: "process", zone: "Payments network", number: "1.0" },
        { name: "Payments", type: "process", zone: "Payments network", number: "2.0" },
        { name: "Fulfilment", type: "process", zone: "Payments network", number: "3.0" },
        { name: "Order records", type: "store", zone: "Payments network" },
      ],
      links: [
        { from: "Mobile app", to: "Checkout", says: "Checkout request" },
        { from: "Checkout", to: "Payments", says: "Charge order" },
        { from: "Payments", to: "Payment provider", says: "Charge request" },
        { from: "Payment provider", to: "Payments", says: "Payment webhook" },
        { from: "Payments", to: "Fulfilment", says: "Paid order" },
        { from: "Fulfilment", to: "Order records", says: "Order row" },
      ],
      threats: [
        {
          on: "Checkout request",
          kind: "Information disclosure",
          says: "Card data exposed",
          response: "Mitigate: encrypt in transit",
        },
        {
          on: "Payment webhook",
          kind: "Spoofing",
          says: "Forged webhook marks order paid",
          response: "Mitigate: verify its signature",
        },
        {
          on: "Checkout",
          kind: "Denial of service",
          says: "Bots flood checkout",
          response: "Mitigate: rate limit per device",
        },
        { on: "Order records", kind: "Repudiation", says: "Edits leave no audit trail" },
      ],
    }
    return `const v = variables({})
insert({ kind: "block", block: "threat-model", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`
  },
  landed: (end) => {
    const drawn = [...end.nodes.values()].filter(({ id }) => doom.onDeck(end.nodes, id))
    const names = drawn.map((node) => doom.propOf(node, "name") ?? "")
    const words = drawn.map((node) => doom.propOf(node, "text")?.chars ?? "")
    return (
      names.filter((name) => name.startsWith("Pin: ")).length === 4 &&
      names.some((name) => name.startsWith("Trust boundary: Public internet | Payments network")) &&
      words.some((text) => /^\d+\. Repudiation: /u.test(text) && !text.includes("Mitigate")) &&
      !words.some((text) => /to\sbe\sdefined/u.test(text)) &&
      words.some((text) => /^\d+\. Spoofing: [^\n]+\nMitigate: /u.test(text))
    )
  },
  wrong: (_, reference) => reference.replace(/"threats":\[.*\]\}/u, '"threats":[]}'),
  reason: "tool",
}
