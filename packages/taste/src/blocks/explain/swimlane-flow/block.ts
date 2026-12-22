import {
  pastMost,
  advise,
  BlockPropertyError,
  type Item,
  items,
  keysOf,
  list,
  filled,
  counts,
  quote,
} from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame, noPadding, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 2, most: 6, steps: 8, alongLane: 6, hardMost: 12 })

type Step = Item<"lane" | "step">

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `swimlane-flow: ${note}`)
}

export const swimlaneFlow = defineBlock({
  name: "swimlane-flow",
  evidence: ["Roles and handoffs in a workflow or experience", "Reporting lines, owners or handoffs"],
  purpose: "Show who does each step of a process.",
  guidance: `Name two to six lanes, one owner each, in the order the work passes. List the steps in order, each with its lane and a verb and object, such as "Checks the item"; a step goes only in the lane of the owner the material names, so ask for an owner you cannot find rather than guessing a lane. Each hand-off draws an arrow into the receiving lane. Keep to ${String(rules.steps)} steps; for one owner use a process flow, and for branches a flowchart.`,
  layout: "grid",
  minimum: { w: "{sizing.swimlaneFlow.minimum.w}" },
  fitWidth: true,
  props: {
    lanes: list(
      filled("Lane", "an owner: a role, team or system"),
      ["Customer", "Store team", "Finance"],
      rules.hardMost,
      `a list of up to ${String(rules.most)} items, each an owner: a role, team or system`,
    ),
    steps: items(
      ["lane", "step"],
      [
        { lane: "Customer", step: "Returns the item" },
        { lane: "Store team", step: "Checks the item" },
        { lane: "Store team", step: "Logs the return" },
        { lane: "Finance", step: "Refunds the card" },
        { lane: "Customer", step: "Sees the refund" },
      ],
      { min: rules.fewest, max: rules.steps, deferMax: true },
      [],
      "Split a longer process at a hand-off into two slides, or move detail into a flowchart per lane",
    ),
  },
  variants: [],
  build: ({ lanes, steps }, kit, _form, width) => {
    const owners = lanes.map((lane) => lane.trim())
    if (owners.length === 0) refuse("lanes", "name the owner of each lane")
    if (owners.length < rules.fewest)
      advise("lanes", "block-form", "a single owner needs no lanes. Use a process flow, or a flowchart if it branches.")
    pastMost("lanes", owners.length, rules.most, {
      things: "lanes",
      reads: "a swimlane flow",
      fix: "Merge owners who work as one team, or split the process at a hand-off.",
    })
    pastMost("steps", steps.length, rules.steps, {
      things: "steps",
      reads: "a swimlane flow",
      fix: "Split the process at a hand-off into two slides.",
    })
    const twice = owners.find((owner, at) => owners.indexOf(owner) !== at)
    if (twice !== undefined) refuse("lanes", `two lanes are named ${quote(twice)}; give each owner one lane`)
    const given = steps as readonly Step[]
    for (const { lane, step } of given) {
      if (!owners.includes(lane.trim()))
        refuse(
          "steps",
          `${quote(step)} sits in ${quote(lane)}, which is not a lane; add the lane of the owner who does it`,
        )
      if (step.trim() === "") refuse("steps", "name every step with a verb and its object")
    }
    const used = new Set(given.map(({ lane }) => lane.trim()))
    if (owners.length > 1 && used.size < rules.fewest)
      advise("steps", "block-form", "every step has the same owner. Use a process flow, or place the hand-offs.")
    for (const owner of owners) {
      const along = given.filter(({ lane }) => lane.trim() === owner).length
      pastMost("steps", along, rules.alongLane, {
        things: `steps in ${quote(owner)}`,
        reads: "a lane",
        fix: "Split the process at a hand-off into two slides.",
      })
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
    const endWidth = kit.number("{layout.region.swimlaneFlow.endWidth}")
    const available = Math.max(
      kit.number("{sizing.swimlaneFlow.minimum.w}"),
      width ?? kit.number("{layout.region.body.w}"),
    )
    const spaced =
      given.length <= kit.number("{layout.region.swimlaneFlow.wideGapStepLimit}") &&
      available >= kit.number("{layout.region.swimlaneFlow.compactBelow}")
    const gap = spaced ? "{space.400}" : "{space.300}"
    const inset = kit.number("{part.node.inset.detail}")
    const flowWidth = available - kit.number("{part.swimlane.band}") - 2 * kit.number("{part.swimlane.inset}")
    const stepWidth = (flowWidth - 2 * endWidth - kit.number(gap) * (columns - 1)) / given.length
    const tallest = Math.max(...given.map(({ step }) => kit.labelSize(step, "caption", stepWidth - 2 * inset).h))
    const sizing = { w: "fill", h: "fill", minH: Math.ceil(tallest + 2 * inset) } as const
    const end = { textPart: "label", size: "detail", align: "center", tone: "plain", weight: "regular" } as const
    const content = (owner: string, at: number): LayoutFrame =>
      gridFrame(
        `Steps: ${laneKeys[at]!}`,
        {
          sizing: { w: "fill", h: "hug" },
          columns: [
            { px: endWidth },
            ...given.map(() => ({ fr: "{layout.region.swimlaneFlow.stepShare}" as const })),
            { px: endWidth },
          ],
          rows: ["hug"],
          gap,
          padding: { ...noPadding, t: "{space.100}", b: "{space.100}" },
        },
        [
          ...(owner === first
            ? [
                kit.part(
                  "node",
                  { name: "Start", text: "Start", kind: "start", ...end },
                  { sizing, cell: { row: 0, col: 0 } },
                ),
              ]
            : []),
          ...given.flatMap(({ lane, step }, order): Child[] =>
            lane.trim() === owner
              ? [
                  kit.part(
                    "node",
                    { name: keys[order]!, text: step, textPart: "label", size: "detail", weight: "regular" },
                    { sizing, cell: { row: 0, col: order + 1 } },
                  ),
                ]
              : [],
          ),
          ...(owner === last
            ? [
                kit.part(
                  "node",
                  { name: "End", text: "End", kind: "end", ...end },
                  { sizing, cell: { row: 0, col: columns - 1 } },
                ),
              ]
            : []),
        ],
      )
    const order = ["Start", ...keys, "End"]
    return columnFrame(
      "Swimlane flow",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" } },
      [
        ...owners.map((owner, at) =>
          kit.part(
            "swimlane",
            { name: `Lane: ${laneKeys[at]!}`, owner, band: "regular-solid" },
            { children: [content(owner, at)] },
          ),
        ),
        ...order
          .slice(1)
          .map((key, at) => kit.part("flow-arrow", { name: `${order[at]!} to ${key}`, from: order[at]!, to: key })),
      ],
    )
  },
})
