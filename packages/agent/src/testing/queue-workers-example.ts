import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const queueScript = (slide: string, props: Readonly<Record<string, unknown>>) => `
const v = variables({})
insert({ kind: "block", block: "queue-workers", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(props)} })`

const elements = [
  { name: "thumbnail-jobs", layer: "Work queue", type: "Queue", technology: "Amazon SQS", does: "", icon: "aws/sqs" },
  ...[1, 2, 3].map((at) => ({
    name: `Resizer ${String(at)}`,
    layer: "Resizers",
    type: "Worker",
    technology: "Amazon ECS",
    does: "",
    icon: "aws/ecs",
  })),
  {
    name: "thumbnail-dead-letter",
    layer: "Dead letter",
    type: "Queue",
    technology: "Amazon SQS",
    does: "",
    icon: "aws/sqs",
  },
]

const deliveries = [1, 2, 3].map((at) => ({
  from: "thumbnail-jobs",
  to: `Resizer ${String(at)}`,
  says: "One job",
  over: "SQS",
}))

const queue = {
  title: "Failed resizes retry after 60 s and park after 3 receives",
  elements,
  links: [
    ...deliveries,
    { from: "Resizers", to: "thumbnail-jobs", says: "Failed job visible again after 60 s", over: "SQS" },
    { from: "Resizers", to: "thumbnail-dead-letter", says: "3rd receive failed", over: "SQS" },
  ],
}

const onDeck = (end: doom.Doom) => [...end.nodes.values()].filter((node) => doom.onDeck(end.nodes, node.id))
const lineLabels = (end: doom.Doom) =>
  onDeck(end).flatMap((node) => {
    const text = doom.propOf(node, "text")?.chars ?? ""
    return doom.propOf(node, "geometry")?.kind === "line" && text !== "" ? [text.replace(/\s+/g, " ")] : []
  })

export const queueWorkersScenario: Scenario = {
  id: "architecture-queue-workers",
  prompt:
    "Draw the Amazon SQS thumbnail-jobs queue feeding three identical Amazon ECS resizers, each receive going to one resizer. A failed job becomes visible again in thumbnail-jobs after the 60 s visibility timeout, and after its 3rd receive it moves to thumbnail-dead-letter. Label every link with what it carries and how it travels.",
  theme: "technical",
  script: (slide) => queueScript(slide, queue),
  wrong: (slide) => queueScript(slide, { ...queue, links: deliveries }),
  landed: (end) =>
    lineLabels(end).length === 5 &&
    lineLabels(end).some((label) => label.includes("visible again after 60 s")) &&
    lineLabels(end).some((label) => label.includes("3rd receive")) &&
    lineLabels(end).filter((label) => label.startsWith("One job")).length === 3,
  reason: "tool",
}
