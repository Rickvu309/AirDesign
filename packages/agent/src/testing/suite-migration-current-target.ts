import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const block = "migration-current-target"

const place = (slide: string, props: Readonly<Record<string, unknown>> = {}) => `
const v = variables({})
insert({ kind: "block", block: "${block}", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`

const texts = (end: doom.Doom) => {
  const diagram = [...end.nodes.values()].find((node) => doom.propOf(node, "origin")?.block === block)
  if (diagram === undefined) return []
  return doom.descendantsOf(end, diagram.id).map((node) => doom.propOf(node, "text")?.chars ?? "")
}

const part = (id: string, zone: string, name: string, technology: string, status: string) => ({
  id,
  zone,
  name,
  type: "Service",
  technology,
  status,
})

export const migrationCurrentTargetScenario: Scenario = {
  id: block,
  prompt:
    "Compare our order system before and after the Azure move, part by part: the order website moves from Nginx to App Service, the nightly Python export is retired, a Service Bus queue for order events is new, and the PostgreSQL order database stays as it is. Give each part an ID that stays the same across both views.",
  theme: "consulting",
  script: place,
  landed: (end) => {
    const drawn = texts(end)
    return (
      drawn.includes("Current") &&
      drawn.includes("Target") &&
      drawn.some((text) => /\bID \S+: Kept\b|\bKept, ID \S+/.test(text))
    )
  },
  wrong: (slide) =>
    place(slide, {
      zones: ["Web", "Data"],
      current: [
        part("C1", "Web", "Order website", "Nginx", "Removed"),
        part("C2", "Data", "Orders", "PostgreSQL", "Removed"),
      ],
      target: [
        part("T1", "Web", "Order website", "App Service", "Added"),
        part("T2", "Data", "Orders", "PostgreSQL", "Added"),
      ],
    }),
  reason: "tool",
}
