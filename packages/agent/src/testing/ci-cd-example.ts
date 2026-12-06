import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const releaseScript = (slide: string, props: Readonly<Record<string, unknown>> = {}) => `
const v = variables({})
insert({ kind: "block", block: "ci-cd-pipeline", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(props)} })`

const genericStages = {
  elements: [
    { name: "Build", layer: "Build", lane: "Staging", type: "Build", technology: "GitLab CI", does: "Compiles" },
    { name: "Tests", layer: "Test gates", lane: "Staging", type: "Test gate", technology: "GitLab CI", does: "Checks" },
    { name: "Release", layer: "Deploy", lane: "Production", type: "", technology: "Argo CD", does: "Ships" },
  ],
  links: [
    { from: "Build", to: "Tests", says: "Runs tests", over: "CI" },
    { from: "Tests", to: "Release", says: "Ships code", over: "CD" },
  ],
}

const onDeck = (end: doom.Doom) => [...end.nodes.values()].filter((node) => doom.onDeck(end.nodes, node.id))
const texts = (end: doom.Doom) => onDeck(end).map((node) => doom.propOf(node, "text")?.chars ?? "")
const lineLabels = (end: doom.Doom) =>
  onDeck(end).flatMap((node) => {
    const text = doom.propOf(node, "text")?.chars ?? ""
    return doom.propOf(node, "geometry")?.kind === "line" && text !== "" ? [text] : []
  })

export const ciCdScenario: Scenario = {
  id: "architecture-ci-cd-pipeline",
  prompt:
    "Draw how a commit to the cart repo on GitLab becomes a running release. Jenkins builds and tags the image cart:2.4, and its unit tests gate it: all 1,240 must pass before Argo CD deploys it to Staging on Kubernetes. A Docker image scan must find no flaws before Argo CD promotes the same cart:2.4 from Staging to Production. Show Source, Build, Test gates and Deploy stages across Staging and Production lanes, and label every step with the release it moves and the tool.",
  script: (slide) => releaseScript(slide),
  wrong: (slide) => releaseScript(slide, genericStages),
  theme: "technical",
  landed: (end) =>
    ["Image build", "Unit tests", "Image scan", "Staging", "Production"].every((name) =>
      texts(end).some((text) => text.includes(name)),
    ) &&
    lineLabels(end).length === 5 &&
    lineLabels(end).every((label) => !label.includes("[")) &&
    lineLabels(end).filter((label) => label.includes("cart:2.4")).length === 5,
  reason: "tool",
}
