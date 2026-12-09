import { BlockPropertyError, choice, keysOf, text, counts } from "../../../tree/index.js"
import { type SubGoal, goalJoins, subgoals } from "../../../tree-props.js"
import { type Child, columnFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ split: 4, actions: 8, levels: 4, leaves: 16 })

const unmeasured = "Measure to be set"
const operators = { plus: "+", times: "×", none: "" } as const

type Placed = { readonly goal: SubGoal; readonly depth: number; readonly parent?: number }
const trailingComparison = / (?=\([^()\n]+\)$)/u

const refuse = (note: string): never => {
  throw new BlockPropertyError("subgoals", `goal-tree: ${note}`)
}

function placed(root: SubGoal): readonly Placed[] {
  const all: Placed[] = []
  const walk = (goal: SubGoal, depth: number, parent: number | undefined) => {
    const kids = goal.subgoals ?? []
    if (kids.length === 1)
      refuse(
        `"${goal.goal}" has one sub-goal, which only restates it; split it into 2 to ${String(rules.split)} or show it as a KPI with its target`,
      )
    const most = kids.every((kid) => (kid.subgoals ?? []).length === 0 && (kid.measure?.trim() ?? "") === "")
      ? rules.actions
      : rules.split
    if (kids.length > most)
      refuse(
        `"${goal.goal}" splits into ${String(kids.length)}; a goal takes 2 to ${String(rules.split)} sub-goals, or up to ${String(rules.actions)} when they are actions with no sub-goals`,
      )
    all.push({ goal, depth, ...(parent === undefined ? {} : { parent }) })
    const at = all.length - 1
    for (const kid of kids) walk(kid, depth + 1, at)
  }
  walk(root, 0, undefined)
  const said = all.map(({ goal }) => goal.goal.trim())
  const twice = said.find((each, at) => said.indexOf(each) !== at)
  if (twice !== undefined) refuse(`"${twice}" appears twice; each goal in the tree names a different change`)
  return all
}

export const goalTree = defineBlock({
  name: "goal-tree",
  evidence: ["Parent goals, hypotheses or connected concepts"],
  purpose: "Split a goal into the sub-goals and actions that deliver it, as a driver tree.",
  guidance:
    "Name each goal as a change in a measure (reduce, increase, improve) and give it its measure: a target, the value now, or its status in words. Give each goal two to four sub-goals that together account for it, or up to eight actions as its last level. Set joins to plus or times when they add up or multiply, or root-plus when only the first rank adds up. Set a sub-goal's join when its children combine differently. Set focus on the goals or actions to stand out. Keep to four levels below the goal and sixteen leaves. Name in balancing the measure that must not get worse.",
  layout: "graph",
  minimum: { w: "{sizing.goalTree.minimum.w}" },
  advice:
    "Keep each action to one line of about 60 characters, or give each branch its own slide with the goal on each.",
  props: {
    goal: text("Cut operating costs by 2027"),
    measure: text("Target €12M, now €4.6M"),
    subgoals: subgoals(
      [
        {
          goal: "Reduce energy costs",
          measure: "Target €5M, now €2.1M",
          subgoals: [
            { goal: "Reduce store power use", measure: "Target €3M, now €1.6M" },
            { goal: "Lower the energy unit price", measure: "Target €2M, now €0.5M" },
          ],
        },
        {
          goal: "Reduce logistics costs",
          measure: "Target €4M, now €1.7M",
          subgoals: [
            { goal: "Increase truck fill", measure: "Target €2.5M, now €1.2M" },
            { goal: "Reduce empty return miles", measure: "Target €1.5M, now €0.5M" },
          ],
        },
        { goal: "Reduce overhead costs", measure: "Target €3M, now €0.8M" },
      ],
      rules.levels,
    ),
    joins: choice([...goalJoins, "root-plus"], "plus"),
    balancing: text("Keep shelf availability at 97% or above"),
  },
  variants: [],
  forms: ["default", "compact"],
  build: ({ goal, measure, subgoals: tree, joins, balancing }, kit, form) => {
    if (goal.trim() === "") throw new BlockPropertyError("goal", "goal-tree: name the goal the tree delivers")
    if (tree.length === 0) refuse(`give the goal 2 to ${String(rules.split)} sub-goals`)
    const defaultJoin = joins === "root-plus" ? "none" : joins
    const rootJoin = joins === "root-plus" ? "plus" : joins
    const all = placed({ goal, measure, join: rootJoin, subgoals: tree })
    const leaves = all.filter(({ goal: each }) => (each.subgoals ?? []).length === 0)
    if (leaves.length > rules.leaves)
      refuse(
        `the tree has ${String(leaves.length)} leaves; keep ${String(rules.leaves)} at most, or give each branch its own slide with the goal on each`,
      )
    const levels = Math.max(...all.map(({ depth }) => depth))
    const keys = keysOf(all.map(({ goal: each }) => each.goal))
    const compact = form === "compact"
    const measured = (parent: number | undefined) =>
      parent === undefined ||
      (all[parent]!.goal.subgoals ?? []).some(({ measure: said }) => (said?.trim() ?? "") !== "")
    const isAction = ({ goal: each, parent }: Placed) =>
      (each.subgoals ?? []).length === 0 && (each.measure?.trim() ?? "") === "" && !measured(parent)
    const nodes = all.map((placed, at): Child => {
      const { goal: each, depth, parent } = placed
      if (isAction(placed))
        return rowFrame(
          `${keys[at]!} row`,
          {
            sizing: { w: "fill", h: "hug" },
            graph: { rank: depth },
            align: "center-left",
          },
          [
            each.focus === true
              ? kit.part("highlight", { name: keys[at]!, text: each.goal, look: "finding", size: "small" })
              : kit.part("note", { name: keys[at]!, text: each.goal, size: "small" }),
          ],
        )
      const measure = each.measure?.trim() || (measured(parent) ? unmeasured : "")
      return kit.part(
        "node",
        {
          name: keys[at]!,
          text: each.goal,
          textPart: "label",
          detailPart: "value-label",
          does: compact ? measure : measure.replace(trailingComparison, "\n"),
          size: "detail",
          inset: compact ? "compact" : "default",
          tone: depth === 0 || each.focus === true ? "soft" : "quiet",
          emphasis: each.focus === true ? "emphasised" : "default",
        },
        { sizing: { w: "fill", h: "hug" }, graph: { rank: depth } },
      )
    })
    const lines = all.flatMap((placed, at) =>
      placed.parent === undefined
        ? []
        : [
            kit.part("branch", {
              name: `${keys[placed.parent]!} to ${keys[at]!}`,
              from: keys[placed.parent]!,
              to: isAction(placed) ? `${keys[at]!} row` : keys[at]!,
              label: operators[all[placed.parent]!.goal.join ?? defaultJoin],
            }),
          ],
    )
    const branchShare = kit.number("{layout.region.goalTree.branchShare}")
    const actionWords = new Map<number, number>()
    for (const each of all.filter(isAction))
      actionWords.set(each.depth, Math.max(actionWords.get(each.depth) ?? 0, each.goal.goal.length))
    const tracks = Array.from({ length: levels + 1 }, (_, rank) => ({
      fr:
        rank === 0
          ? kit.number("{layout.region.goalTree.rootShare}")
          : branchShare *
            Math.min(
              kit.number("{layout.region.goalTree.actionShare}"),
              Math.max(1, (actionWords.get(rank) ?? 0) / kit.number("{layout.region.goalTree.charsPerShare}")),
            ),
    }))
    const drawn: Child = {
      type: "frame",
      name: "Goals",
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: {
          mode: "graph",
          direction: "right",
          arrange: "tree",
          ranks: tracks,
          rankGap: compact ? "{space.200}" : "{space.500}",
          gap: compact ? "{space.050}" : "{space.100}",
          padding: noPadding,
        },
      },
      children: [...nodes, ...lines],
    }
    return columnFrame(
      "Goal tree",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        drawn,
        ...(balancing.trim() === ""
          ? []
          : [kit.part("caption", { name: "Balancing measure", text: `**Balancing measure:** ${balancing}` })]),
      ],
    )
  },
})
