import { BlockPropertyError, type Item, items, keysOf, list, filled, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 2, most: 6, steps: 8, alongLane: 6 })

const unknownOwner = "Owner to be agreed"

type Step = Item<"lane" | "step">

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `swimlane-flow: ${note}`)
}

export const swimlaneFlow = defineBlock({
  name: "swimlane-flow",
  need: "explain",
  purpose: "Show who does each step of a process.",
  guidance: `Name two to six lanes, one owner each, in the order the work passes. List the steps in order, each with its lane and a verb and object, such as "Checks the item"; a step whose owner is not known goes in a lane named "${unknownOwner}". Each hand-off draws an arrow into the receiving lane. Keep to ${String(rules.steps)} steps; for one owner use a process flow, and for branches a flowchart.`,
  layout: "grid",
  minimum: { w: "{sizing.swimlaneFlow.minimum.w}" },
  props: {
    lanes: list(filled("Lane", "an owner: a role, team or system"), ["Customer", "Store team", "Finance"], rules.most),
    steps: items(
      ["lane", "step"],
      [
        { lane: "Customer", step: "Returns the item" },
        { lane: "Store team", step: "Checks the item" },
        { lane: "Store team", step: "Logs the return" },
        { lane: "Finance", step: "Refunds the card" },
        { lane: "Customer", step: "Sees the refund" },
      ],
      { min: rules.fewest, max: rules.steps },
      [],
      "Split a longer process at a hand-off into two slides, or move detail into a flowchart per lane",
    ),
  },
  variants: [],
  build: ({ lanes, steps }, kit) => {
    const owners = lanes.map((lane) => lane.trim())
    if (owners.length < rules.fewest)
      refuse("lanes", "a single owner needs no lanes: use a process flow, or a flowchart if it branches")
    const twice = owners.find((owner, at) => owners.indexOf(owner) !== at)
    if (twice !== undefined) refuse("lanes", `two lanes are named "${twice}"; give each owner one lane`)
    const given = steps as readonly Step[]
    for (const { lane, step } of given) {
      if (!owners.includes(lane.trim()))
        refuse("steps", `"${step}" sits in "${lane}", which is not a lane; add the lane or use "${unknownOwner}"`)
      if (step.trim() === "") refuse("steps", "name every step with a verb and its object")
    }
    const used = new Set(given.map(({ lane }) => lane.trim()))
    if (used.size < rules.fewest) refuse("steps", "every step has the same owner: use a process flow")
    for (const owner of owners) {
      const along = given.filter(({ lane }) => lane.trim() === owner).length
      if (along > rules.alongLane)
        refuse("steps", `"${owner}" holds ${String(along)} steps; split the process at a hand-off into two slides`)
    }
    const laneKeys = keysOf(owners)
    const keys = keysOf(
      given.map(({ step }) => step),
      undefined,
      ["Start", "End"],
    )
    const first = given[0]!.lane.trim()
    const last = given.at(-1)!.lane.trim()
    const columns = given.length + 2
    const content = (owner: string, at: number): LayoutFrame => ({
      type: "frame",
      name: `Steps: ${laneKeys[at]!}`,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: {
          mode: "grid",
          columns: Array.from({ length: columns }, (_, column) => ({
            fr:
              column === 0 || column === columns - 1
                ? "{layout.region.swimlaneFlow.endShare}"
                : "{layout.region.swimlaneFlow.stepShare}",
          })),
          rows: ["hug"],
          gap: "{space.300}",
          padding: { t: 0, r: 0, b: 0, l: 0 },
        },
      },
      children: [
        ...(owner === first
          ? [
              kit.part(
                "node",
                { name: "Start", text: "Start", textPart: "label", kind: "start", size: "detail", align: "center" },
                { sizing: { w: "fill", h: "hug" }, cell: { row: 0, col: 0 } },
              ),
            ]
          : []),
        ...given.flatMap(({ lane, step }, order): Child[] =>
          lane.trim() === owner
            ? [
                kit.part(
                  "node",
                  { name: keys[order]!, text: step, textPart: "label", size: "detail" },
                  { sizing: { w: "fill", h: "hug" }, cell: { row: 0, col: order + 1 } },
                ),
              ]
            : [],
        ),
        ...(owner === last
          ? [
              kit.part(
                "node",
                { name: "End", text: "End", textPart: "label", kind: "end", size: "detail", align: "center" },
                { sizing: { w: "fill", h: "hug" }, cell: { row: 0, col: columns - 1 } },
              ),
            ]
          : []),
      ],
    })
    const order = ["Start", ...keys, "End"]
    return {
      type: "frame",
      name: "Swimlane flow",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: [
        ...owners.map((owner, at) =>
          kit.part("swimlane", { name: `Lane: ${laneKeys[at]!}`, owner }, { children: [content(owner, at)] }),
        ),
        ...order
          .slice(1)
          .map((key, at) => kit.part("flow-arrow", { name: `${order[at]!} to ${key}`, from: order[at]!, to: key })),
      ],
    }
  },
})
