import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"
import { isZone, wordsOn } from "./suite-container-view.js"

const centred = (slide: string, block: string, props: unknown) => `
const v = variables({})
const view = insert({ kind: "block", block: "${block}", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })
const { w, h } = get({ target: view }).box
move({ targets: [view], box: { x: v["layout.margin.side"] + (v["layout.region.body.w"] - w) / 2, y: v["layout.region.body.y"] + (v["layout.region.body.h"] - h) / 2 } })
void 0`

const texts = (end: doom.Doom) =>
  [...end.nodes.values()].flatMap((node) => {
    if (!doom.onDeck(end.nodes, node.id)) return []
    const geometry = doom.propOf(node, "geometry")
    return [
      {
        text: wordsOn(end, node),
        line: geometry?.kind === "line" && !(doom.propOf(node, "name") ?? "").includes(" owns "),
        dashed: geometry?.kind === "line" && doom.propOf(node, "stroke")?.dash === "dash",
        zone: isZone(end, node),
      },
    ]
  })

const estate = {
  estate: "Harbour Water",
  finding: "Billing depends on meter readings from operations",
  zones: [{ name: "Customers" }, { name: "Operations" }],
  elements: [
    { name: "Customer app", layer: "Customers", does: "Takes meter photos", owner: "Digital team" },
    { name: "Billing system", layer: "Customers", does: "Issues bills", owner: "" },
    { name: "Meter platform", layer: "Operations", does: "Reads meters", owner: "Network team" },
  ],
  links: [
    { from: "Customer app", to: "Meter platform", says: "Sends photos", over: "HTTPS" },
    { from: "Meter platform", to: "Billing system", says: "Sends readings", over: "SFTP" },
  ],
}

export const systemLandscapeScenario: Scenario = {
  id: "architecture-system-landscape",
  prompt:
    "Map Harbour Water's estate as a system landscape: the Customers domain holds the customer app (Digital team) and the billing system (owner not agreed yet); the Operations domain holds the meter platform (Network team). The app sends meter photos to the meter platform over HTTPS, and the platform sends readings to billing over SFTP.",
  theme: "consulting",
  script: (slide) => centred(slide, "system-landscape", estate),
  landed: (end) => {
    const placed = texts(end)
    return (
      placed.filter(({ zone }) => zone).length === 2 &&
      placed.filter(({ text }) => text.includes("Owner: ")).length === 2 &&
      !placed.some(({ text }) => /to\sbe\sagreed/u.test(text)) &&
      placed.some(({ text }) => text.includes("Owner: Network team")) &&
      placed.filter(({ line, text }) => line && text !== "").length === 2
    )
  },
  wrong: (_, script) => script.replace('{"name":"Operations"}', '{"name":"Customers"}'),
  reason: "tool",
}

const groceries = {
  product: "Basketful",
  finding: "Orders hear of payments only through the bus",
  zones: [
    { name: "Ordering", team: "Checkout team" },
    { name: "Payments", team: "Money team" },
  ],
  elements: [
    { name: "Order store", layer: "Ordering", type: "Database", technology: "Aurora", does: "Holds orders" },
    { name: "Order service", layer: "Ordering", type: "Service", technology: "Go", does: "Takes orders" },
    { name: "Payment service", layer: "Payments", type: "Service", technology: "Java", does: "Charges cards" },
    { name: "Payment ledger", layer: "Payments", type: "Database", technology: "MySQL", does: "Holds charges" },
    { name: "Event bus", layer: "", type: "Message bus", technology: "Kafka", does: "Carries payment events" },
  ],
  links: [
    { from: "Order service", to: "Payment service", says: "POST /charges", over: "HTTPS", kind: "call" },
    { from: "Payment service", to: "Event bus", says: "Publishes PaymentMade", over: "Kafka", kind: "event" },
    { from: "Event bus", to: "Order service", says: "Delivers PaymentMade", over: "Kafka", kind: "event" },
  ],
}

export const microservicesMapScenario: Scenario = {
  id: "architecture-microservices-map",
  prompt:
    "Draw Basketful's microservices map. The Checkout team owns the Ordering lane (order service in Go with its Aurora order store); the Money team owns the Payments lane (payment service in Java with its MySQL ledger). The order service calls POST /charges on the payment service over HTTPS, the payment service publishes PaymentMade to the Kafka event bus, and the bus delivers it to the order service.",
  theme: "technical",
  script: (slide) => centred(slide, "microservices-map", groceries),
  landed: (end) => {
    const placed = texts(end)
    const lines = placed.filter(({ line }) => line)
    return (
      placed.filter(({ zone }) => zone).length === 2 &&
      placed.some(({ text }) => text.includes("Checkout team")) &&
      lines.length === 3 &&
      lines.filter(({ dashed }) => dashed).length === 2 &&
      lines.some(({ dashed, text }) => !dashed && text.includes("POST /charges"))
    )
  },
  wrong: (_, script) => script.replaceAll('"kind":"event"', '"kind":"call"'),
  reason: "tool",
}
