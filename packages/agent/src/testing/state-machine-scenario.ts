import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const access = {
  heading: "The door relocks after it closes",
  object: "Office door lock",
  states: [
    { id: "locked", name: "Locked" },
    { id: "unlocked", name: "Unlocked" },
    { id: "open", name: "Open" },
    { id: "closed", name: "Closed" },
    { id: "relocked", name: "Relocked" },
  ],
  transitions: [
    { from: "$initial", to: "locked" },
    { from: "locked", to: "unlocked", event: "Badge scan", guard: "access granted", effect: "Release latch" },
    { from: "unlocked", to: "open", event: "Open door" },
    { from: "open", to: "closed", event: "Close door" },
    { from: "closed", to: "relocked", event: "Engage latch" },
    { from: "relocked", to: "$final" },
  ],
}

const accessScript = (slide: string, props: typeof access) => `
const v = variables({})
const made = insert({ kind: "block", block: "state-machine", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })
const read = get({ target: made })
const byId = new Map(read.nodes.map((node) => [node.id, node]))
const yInBlock = (node) => {
  let y = 0
  for (let at = node; at.id !== made; at = byId.get(at.parent)) {
    if (at.box === undefined) return undefined
    y += at.box.y
  }
  return y
}
const inked = (node) => node.kind !== "frame" || node.fill !== undefined
const drawn = read.nodes.filter((node) => node.id !== made && inked(node))
const labels = drawn.map((node) => ({ y: yInBlock(node), h: node.box?.h }))
const laid = labels.every((box) => box.y !== undefined && box.h !== undefined)
const top = laid ? Math.min(...labels.map((box) => box.y)) : 0
const bottom = laid ? Math.max(...labels.map((box) => box.y + box.h)) : read.box.h
const middle = v["layout.region.body.y"] + v["layout.region.body.h"] / 2
move({ targets: [made], box: { y: middle - (top + bottom) / 2 } })`

export const stateMachineScenario: Scenario = {
  id: "state-machine-office-door",
  prompt:
    "Show one office door lock through a badge access attempt. Start in Locked. A badge scan with access granted releases the latch and switches it to Unlocked. Follow the door through Open and Closed until engaging the latch leaves it Relocked and completes the attempt. Center the lifecycle in the slide body and show the initial and final markers, state IDs, and UML transition notation. Use the title to say what happens when the door closes.",
  theme: "technical",
  script: (slide) => accessScript(slide, access),
  landed: (end) => {
    const nodes = [...end.nodes.values()].filter((node) => doom.onDeck(end.nodes, node.id))
    const names = nodes.map((node) => doom.propOf(node, "name"))
    return (
      names.includes("Initial dot") &&
      names.includes("Final ring") &&
      nodes.some((node) =>
        /Badge scan\s+if access granted\s+\/ Release latch/u.test(doom.propOf(node, "text")?.chars ?? ""),
      )
    )
  },
  wrong: (slide) =>
    accessScript(slide, { ...access, transitions: access.transitions.map(({ from, to }) => ({ from, to })) }),
  reason: "landed",
}
