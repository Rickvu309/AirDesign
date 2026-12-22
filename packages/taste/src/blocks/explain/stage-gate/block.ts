import {
  advise,
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  focusIn,
  type Item,
  items,
  keysOf,
  text,
  counts,
  quote,
} from "../../../tree/index.js"
import {
  type Child,
  type LayoutFrame,
  columnFrame,
  gridFrame,
  noPadding,
  originBox,
  rowFrame,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { stateOf } from "../../../families/time/index.js"

const rules = counts({ fewest: 3, most: 8, perStage: 3, gateAfter: 2, halves: 2 })

type Stage = Item<"name" | "activities">
type Gate = Item<"name" | "criteria">

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `stage-gate: ${note}`)
}

function checked(stages: readonly Stage[], gates: readonly Gate[]) {
  if (stages.length < rules.fewest)
    advise(
      "stages",
      "block-count",
      `two stages hold one decision; a stage gate reads best with ${String(rules.fewest)} to ${String(rules.most)}. Use decisions needed, or a recommendation with the one decision it asks for.`,
    )
  if (stages.length > rules.most)
    refuse(
      "stages",
      `${String(rules.most)} stages is the most one row holds; group the stages under the gate that closes each group, and list the smaller steps as activities`,
    )
  if (gates.length !== stages.length - 1)
    refuse(
      "gates",
      `${String(stages.length)} stages need ${String(stages.length - 1)} gates, one between each pair of stages; this gives ${String(gates.length)}`,
    )
  const names = stages.map(({ name }) => name.trim())
  names.forEach((name, at) => {
    if (name === "") refuse("stages", `name stage ${String(at + 1)}`)
    if (names.indexOf(name) !== at)
      refuse("stages", `two stages are named ${quote(name)}; give each stage its own name`)
  })
  gates.forEach(({ name }, at) => {
    if (name.trim() === "")
      refuse("gates", `name gate ${String(at + 1)} by the decision it takes, such as "Budget approval"`)
  })
  return names
}

const stageColumn = (at: number) => at * rules.perStage
const gateColumn = (at: number) => at * rules.perStage + rules.gateAfter

function gateWords(kit: Kit, { name, criteria }: Gate, key: string, at: number, passed: boolean): LayoutFrame {
  return columnFrame(
    `Decision: ${key}`,
    {
      cell: { row: 0, col: gateColumn(at) - 1, colSpan: rules.perStage },
      sizing: { w: "fill", h: "fill" },
      gap: "{space.050}",
      padding: { ...noPadding, b: "{space.400}" },
      align: "bottom-center",
    },
    [
      kit.part("label", {
        name: `Standing: ${key}`,
        text: `Gate ${String(at + 1)}: ${passed ? "Passed" : "Go / no-go"}`,
        size: "small",
        align: "center",
        emphasis: "muted",
      }),
      kit.part("header", { name: `Gate: ${key}`, text: name, size: "smaller", align: "center" }),
      ...(criteria.trim() === ""
        ? []
        : [
            kit.part("caption", {
              name: `Criteria: ${key}`,
              text: criteria,
              size: "compact",
              ink: "inherit",
              align: "center",
            }),
          ]),
    ],
  )
}

function gateMark(kit: Kit, key: string, at: number, passed: boolean): LayoutFrame {
  return rowFrame(
    `Mark: ${key}`,
    { cell: { row: 1, col: gateColumn(at) }, sizing: { w: "hug", h: "fill" }, align: "center-center" },
    [
      kit.part("milestone", {
        name: `Diamond: ${key}`,
        shape: "diamond",
        size: "large",
        state: passed ? "done" : "planned",
      }),
    ],
  )
}

function stageDetail(
  kit: Kit,
  { activities }: Stage,
  key: string,
  at: number,
  { state, marker }: { readonly state: string; readonly marker: ListMarker },
): LayoutFrame {
  return columnFrame(
    `Detail: ${key}`,
    {
      cell: { row: 2, col: stageColumn(at), colSpan: rules.halves },
      sizing: { w: "fill", h: "hug" },
      gap: "{gap.related}",
    },
    [
      ...(state === ""
        ? []
        : [kit.part("label", { name: `State: ${key}`, text: state, size: "small", emphasis: "muted" })]),
      ...(activities.trim() === ""
        ? []
        : [kit.part("list-item", { name: `Activities: ${key}`, text: activities, size: "caption", marker })]),
    ],
  )
}

export const stageGate = defineBlock({
  name: "stage-gate",
  evidence: ["Branches, choices or approvals between steps", "Phases, approvals or progress through a plan"],
  purpose: "Show stages in order with the go or no-go decision a project must pass between each pair.",
  guidance:
    'List three to eight stages in time order, each named in the same form, with its activities one per line. Items are numbered as steps in order; set marker to bullet when their order does not matter. Give one gate between each pair of stages, named by the decision it takes ("Budget approval"), with criteria that say what must be shown to pass; leave criteria or activities empty while they are not known, and the block prints nothing in their place. Every gate is a go or no-go decision. Set current to the stage the project is in now: the stages before it read Done and the gates before it Passed. Use phases when there are no decisions between stages, a flowchart when a decision sends work down different paths, and decisions needed when the point is the decisions themselves.',
  layout: "sequence",
  minimum: ({ stages }) => ({
    w:
      stages.length > rules.fewest
        ? "{sizing.stageGate.minimum.moreStages.w}"
        : "{sizing.stageGate.minimum.threeStages.w}",
  }),
  props: {
    stages: items(
      ["name", "activities"],
      [
        {
          name: "Plan",
          activities: "Define the service need\nScreen three route options\nEstimate the cost within 30%",
        },
        {
          name: "Design",
          activities: "Survey the chosen route\nComplete the detailed design\nFix the budget within 10%",
        },
        {
          name: "Build",
          activities: "Tender the main contract\nLay and test the track\nTrain the operating staff",
        },
        {
          name: "Operate",
          activities: "Run the first year of service\nSettle the final accounts\nPublish the lessons learned",
        },
      ],
      { min: rules.fewest, max: rules.most, deferMax: true, least: 2 },
    ),
    gates: items(
      ["name", "criteria"],
      [
        { name: "Budget approval", criteria: "Go when the business case returns $1.50 per $1 spent" },
        { name: "Contract award", criteria: "Go when the best bid fits the approved budget" },
        { name: "Hand-over approval", criteria: "Go when the safety tests pass and staff are trained" },
      ],
      { min: rules.fewest - 1, max: rules.most - 1, deferMax: true, least: 0 },
    ),
    current: text("Design", 'text matching the stage the project is in now, or "" to show no standing'),
    marker: itemOrder("number"),
  },
  variants: [],
  build: ({ stages, gates, current, marker }, kit) => {
    const names = checked(stages, gates)
    const now = names.indexOf(focusIn("stage-gate", current.trim(), names, "current"))
    const keys = keysOf(names)
    const gateKeys = keysOf(gates.map(({ name }) => name))
    return gridFrame(
      "Stage gate",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        columns: names.flatMap((_, at) => [
          ...Array.from({ length: rules.halves }, () => ({ fr: 1 })),
          ...(at === names.length - 1 ? [] : ["hug" as const]),
        ]),
        rows: ["hug", "hug", "hug"],
        gap: "{gap.related}",
      },
      [
        ...gates.flatMap((gate, at): Child[] => [
          gateWords(kit, gate, gateKeys[at]!, at, at < now),
          gateMark(kit, gateKeys[at]!, at, at < now),
        ]),
        ...names.map((name, at) =>
          kit.part(
            "chevron",
            {
              name: `Stage: ${keys[at]!}`,
              text: name,
              tail: at === 0 ? "flat" : "notched",
              tone: now >= 0 && at <= now ? "light" : "quiet",
              emphasis: at === now ? "emphasised" : "default",
            },
            { cell: { row: 1, col: stageColumn(at), colSpan: rules.halves } },
          ),
        ),
        ...stages.map((stage, at) => stageDetail(kit, stage, keys[at]!, at, { state: stateOf(at, now), marker })),
      ],
    )
  },
})
