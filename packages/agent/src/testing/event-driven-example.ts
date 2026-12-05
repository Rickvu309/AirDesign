import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const eventScript = (slide: string, props: Readonly<Record<string, unknown>> = {}) => `
const v = variables({})
insert({ kind: "block", block: "event-driven", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(props)} })`

const workerPool = {
  elements: [
    { name: "Checkout", layer: "Producers", type: "", technology: "Cloud Run", does: "Takes orders" },
    { name: "orders-queue", layer: "Queue", type: "Queue", technology: "Cloud Tasks", does: "Holds orders" },
    { name: "Worker A", layer: "Workers", type: "", technology: "Cloud Run", does: "Packs orders" },
    { name: "Worker B", layer: "Workers", type: "", technology: "Cloud Run", does: "Packs orders" },
  ],
  links: [
    { from: "Checkout", to: "orders-queue", says: "Order jobs", over: "HTTPS" },
    { from: "orders-queue", to: "Worker A", says: "Order jobs", over: "pull" },
    { from: "orders-queue", to: "Worker B", says: "Order jobs", over: "pull" },
  ],
}

const onDeck = (end: doom.Doom) => [...end.nodes.values()].filter((node) => doom.onDeck(end.nodes, node.id))
const texts = (end: doom.Doom) => onDeck(end).map((node) => doom.propOf(node, "text")?.chars ?? "")
const lineLabels = (end: doom.Doom) =>
  onDeck(end).flatMap((node) => {
    const text = doom.propOf(node, "text")?.chars ?? ""
    return doom.propOf(node, "geometry")?.kind === "line" && text !== "" ? [text] : []
  })

export const eventDrivenScenario: Scenario = {
  id: "architecture-event-driven",
  prompt:
    "Draw the Google Cloud order events architecture: Checkout and Payments on Cloud Run publish Order placed and Order paid to one Pub/Sub topic named orders. Shipping on GKE and Email on Cloud Run each read every order event through their own subscription, shipping-sub and email-sub. Show the event types on the topic and label every hand-off with the events and how they travel.",
  script: (slide) => eventScript(slide),
  wrong: (slide) => eventScript(slide, workerPool),
  theme: "technical",
  landed: (end) =>
    texts(end).some((text) => text.startsWith("orders") && text.includes("Order placed, Order paid")) &&
    ["shipping-sub", "email-sub", "Shipping", "Email"].every((name) =>
      texts(end).some((text) => text.startsWith(name)),
    ) &&
    lineLabels(end).length === 6 &&
    lineLabels(end).every((label) => /\[[^\]]+\]$/.test(label)),
  reason: "tool",
}
