import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const stack = {
  title: "Security, compliance and operations reach every level of the claims platform",
  bands: [
    { name: "Channels", chips: ["Claim portal", "Agent desktop"] },
    { name: "Services", chips: ["Claim intake", "Fraud scoring"] },
    { name: "Data", chips: ["Claim records", "Event log"] },
    { name: "Infrastructure", chips: ["Clusters", "Networks"] },
  ],
  rails: [{ name: "Security" }, { name: "Compliance" }, { name: "Operations" }],
}

const place = (slide: string, props: Readonly<Record<string, unknown>>) => `
const v = variables({})
insert({ kind: "block", block: "reference-stack", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`

const texts = (end: doom.Doom) => {
  const drawn = [...end.nodes.values()].find((node) => doom.propOf(node, "origin")?.block === "reference-stack")
  if (drawn === undefined) return []
  return doom.descendantsOf(end, drawn.id).map((node) => doom.propOf(node, "name") ?? "")
}

export const referenceStackScenario: Scenario = {
  id: "reference-stack",
  prompt:
    "Draw our claims platform as a reference stack: channels on top (claim portal, agent desktop), then services (claim intake, fraud scoring), data (claim records, event log) and infrastructure (clusters, networks) at the bottom. Security, compliance and operations each apply to every level.",
  theme: "technical",
  script: (slide) => place(slide, stack),
  landed: (end) => {
    const names = texts(end)
    return ["Rail name: Security", "Rail name: Compliance", "Rail name: Operations"].every((rail) =>
      names.includes(rail),
    )
  },
  wrong: (slide) => place(slide, { ...stack, rails: [{ name: "Security" }] }),
  reason: "landed",
}
