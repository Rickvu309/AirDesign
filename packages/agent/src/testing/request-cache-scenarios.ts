import * as doom from "@airdesign/doom"
import { blockOf } from "@airdesign/taste"

import type { Scenario } from "./suite-architecture.js"

const textsOf = (end: doom.Doom) =>
  [...end.nodes.values()].flatMap((node) =>
    doom.onDeck(end.nodes, node.id) ? [(doom.propOf(node, "text")?.chars ?? "").replace(/\s+/g, " ")] : [],
  )

const iconsIn = (end: doom.Doom, pack: string) =>
  [...end.nodes.values()].filter((node) => {
    const geometry = doom.propOf(node, "geometry")
    return doom.onDeck(end.nodes, node.id) && geometry?.kind === "icon" && geometry.name.startsWith(`${pack}/`)
  })

function diagramSample(name: string) {
  return Object.fromEntries(Object.entries(blockOf(name)!.props).map(([key, property]) => [key, property.default]))
}

const checkoutPath = {
  title: "The orders store takes half the checkout budget",
  elements: [
    {
      name: "Edge",
      layer: "Entry",
      type: "Edge",
      technology: "Amazon CloudFront",
      does: "Receives checkout",
      icon: "aws/cloudfront",
    },
    {
      name: "Load balancer",
      layer: "Ingress",
      type: "Ingress",
      technology: "AWS load balancer",
      does: "Routes checkout",
      icon: "aws/elb",
    },
    {
      name: "Checkout API",
      layer: "Compute",
      type: "Service",
      technology: "AWS Fargate",
      does: "Prices the cart",
      icon: "aws/fargate",
    },
    {
      name: "Orders store",
      layer: "Data",
      type: "Database",
      technology: "Aurora",
      does: "Reads order data",
      icon: "aws/aurora",
    },
  ],
  links: [
    { from: "Edge", to: "Load balancer", over: "HTTPS" },
    { from: "Load balancer", to: "Checkout API", over: "HTTPS" },
    { from: "Checkout API", to: "Orders store", over: "SQL" },
  ],
  hops: [
    { name: "Edge", ms: 20 },
    { name: "Load balancer", ms: 20 },
    { name: "Checkout API", ms: 80 },
    { name: "Orders store", ms: 150 },
  ],
  budget: { name: "Checkout budget (99th percentile)", ms: 300, allowance: { name: "Network transit", ms: 30 } },
}

const centeredBlockScript = (slide: string, block: string, props: Readonly<Record<string, unknown>>) => `
const v = variables({})
const own = insert({ kind: "block", block: ${JSON.stringify(block)}, parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })
const { w, h } = get({ target: own }).box
move({ targets: [own], box: { x: v["layout.margin.side"] + (v["layout.region.body.w"] - w) / 2, y: v["layout.region.body.y"] + (v["layout.region.body.h"] - h) / 2 } })`

const cacheSample = (): Readonly<Record<string, unknown>> => ({
  ...diagramSample("cache-pattern"),
  title: "A catalogue hit skips PostgreSQL",
})

export const cachePatternScenario: Scenario = {
  id: "cache-pattern-catalogue",
  prompt:
    "For our Azure catalogue, show cache-aside across App Service, Redis and PostgreSQL. A hit returns the product from Redis. On a miss the app gets the product row from PostgreSQL and caches it for five minutes. For a price change the app updates PostgreSQL first, then evicts the Redis entry. Key the hit and conditional routes.",
  theme: "technical",
  script: (slide) => centeredBlockScript(slide, "cache-pattern", cacheSample()),
  landed: (end) => {
    const lines = textsOf(end)
    return (
      iconsIn(end, "azure").length === 3 &&
      ["Hit", "Miss", "Fill", "Write 1", "Write 2"].every((kind) => lines.some((line) => line.startsWith(`${kind}:`)))
    )
  },
  wrong: (slide) => {
    const { policy: _policy, ...system } = cacheSample()
    return centeredBlockScript(slide, "cache-pattern", system)
  },
  reason: "tool",
}

export const requestPathScenario: Scenario = {
  id: "request-path-checkout",
  prompt:
    "Follow checkout from CloudFront to the load balancer over HTTPS, then to the Fargate API over HTTPS and Aurora over SQL. Allocate 20 ms to the edge, 20 ms to the balancer, 80 ms to the API and 150 ms to the orders store. Show the 300 ms checkout p99 budget including a 30 ms network transit reserve.",
  theme: "technical",
  script: (slide) => centeredBlockScript(slide, "request-path", checkoutPath),
  landed: (end) =>
    iconsIn(end, "aws").length === 4 &&
    textsOf(end).some((text) => text.includes("Checkout budget (99th percentile) · 300 ms")) &&
    textsOf(end).some((text) => text.includes("Network transit · 30 ms")),
  wrong: (slide) => {
    const { hops: _hops, ...untimed } = checkoutPath
    return centeredBlockScript(slide, "request-path", untimed)
  },
  reason: "tool",
}
