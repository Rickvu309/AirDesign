import {
  type NodeId,
  type Resolved,
  type Theme,
  type TreeNode,
  type Variables,
  doomFromTree,
  measureWith,
  propOf,
  resolveSlide,
  textArea,
} from "@airdesign/doom"

import { BlockPropertyError, blockRules, type Item, items } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./definition.js"

const rules = blockRules({ main: 6, decisions: 4, eventShare: 0.8, stepShare: 1, decisionShare: 1.6 })

type Step = Item<"name" | "kind" | "says">
type Branch = Item<"from" | "says" | "name" | "to">
type Kind = "start" | "step" | "decision" | "end"
type Side = "above" | "below"

const kindsOnLine: readonly string[] = ["start", "step", "decision", "end"]
const shares: Readonly<Record<Kind, number>> = {
  start: rules.eventShare,
  end: rules.eventShare,
  step: rules.stepShare,
  decision: rules.decisionShare,
}
const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `flowchart: ${note}`)
}

function checkLine(steps: readonly Step[]): readonly Kind[] {
  const kinds = steps.map(({ name, kind }) => {
    if (name.trim() === "") refuse("steps", "name every step")
    if (!kindsOnLine.includes(kind)) refuse("steps", `${name} must be a start, step, decision or end, not "${kind}"`)
    return kind as Kind
  })
  if (kinds[0] !== "start") refuse("steps", "begin the main line with its start")
  if (kinds.at(-1) !== "end") refuse("steps", "end the main line with its end")
  if (kinds.slice(1, -1).some((kind) => kind === "start" || kind === "end"))
    refuse("steps", "a flowchart has one start and its main line one end; put other ends on branches")
  const decisions = kinds.filter((kind) => kind === "decision").length
  if (decisions === 0)
    refuse("steps", "a flowchart needs a decision; for steps in order without one, use the process flow block")
  if (decisions > rules.decisions)
    refuse(
      "steps",
      `keep ${String(rules.decisions)} decisions at most on one slide; split the procedure across slides at a decision`,
    )
  steps.forEach(({ name, says }, at) => {
    if (kinds[at] === "decision" && says.trim() === "")
      refuse("steps", `${name}: say the answer that leads on along the main line, such as "Yes"`)
    if (kinds[at] !== "decision" && says.trim() !== "")
      refuse("steps", `${name}: only a decision's exits carry an answer`)
  })
  return kinds
}

function checkBranches(steps: readonly Step[], kinds: readonly Kind[], branches: readonly Branch[]): void {
  const main = steps.map(({ name }) => name)
  const all = [...main, ...branches.map(({ name }) => name)]
  const twice = all.find((name, at) => all.indexOf(name) !== at)
  if (twice !== undefined) refuse("branches", `two nodes are named "${twice}"; give each node its own name`)
  for (const { from, says, name, to } of branches) {
    const at = main.indexOf(from)
    if (at === -1 || kinds[at] !== "decision") refuse("branches", `${from} is no decision on the main line`)
    if (name.trim() === "") refuse("branches", `name the step after ${from}`)
    if (says.trim() === "") refuse("branches", `${from} to ${name}: say the answer this exit stands for, such as "No"`)
    if (says.trim() === steps[at]!.says.trim())
      refuse("branches", `${from}: each exit stands for a different answer, but both say "${says}"`)
    if (to !== "" && !main.includes(to)) refuse("branches", `${name} goes on to ${to}, which is not on the main line`)
    if (to === from || to === main[0])
      refuse("branches", `${name} cannot return to ${to}; return to a step after the start and before ${from}`)
  }
  main.forEach((name, at) => {
    const exits = branches.filter(({ from }) => from === name).length
    if (kinds[at] === "decision" && exits !== 1)
      refuse("branches", `${name} needs exactly one branch for its other answer, not ${String(exits)}`)
  })
}

const estimate = measureWith({})

function fitQuestions(tree: TreeNode, theme: Theme, variables: Variables): void {
  const props = typeof tree.props === "object" ? tree.props : {}
  const placed: TreeNode = {
    ...tree,
    props: { ...props, ...(props.box === undefined ? {} : { box: { ...props.box, x: 0, y: 0 } }) },
  }
  const room = { w: props.box?.w ?? 0, h: Number(variables["layout.region.body.h"]) }
  const grown = doomFromTree({ theme, size: room, slides: [{ children: [placed] }] })
  const decisions = (resolveSlide(grown.doom, grown.slides[0]!, estimate)[0]?.children ?? []).filter(
    (node: Resolved) => node.geometry?.kind === "preset" && node.geometry.name === "flowChartDecision",
  )
  for (const { id, box, geometry, text } of decisions) {
    const need = (text?.lines ?? []).reduce((total, line) => total + line.h, 0)
    if (need > textArea(geometry, box.w, box.h).h + 1)
      refuse(
        "steps",
        `${propOf(grown.doom.nodes.get(id as NodeId), "name") ?? "a question"} runs past its diamond; ask the question in a few short words, such as "Receipts in order?"`,
      )
  }
}

export const flowchart = defineBlock({
  name: "flowchart",
  need: "explain",
  purpose: "Show a procedure that branches at yes-or-no decisions.",
  guidance:
    "List the main line in order, from its start to its end; write each decision as a question and give the answer that leads on. Give every decision one branch for its other answer: a branch step returns to an earlier step, rejoins a later one, or ends the flow when it goes nowhere.",
  layout: "grid",
  minimum: blockRules({ w: 1024 }),
  props: {
    steps: items(
      ["name", "kind", "says"],
      [
        { name: "Claim filed", kind: "start", says: "" },
        { name: "Check the receipts", kind: "step", says: "" },
        { name: "Receipts in order?", kind: "decision", says: "Yes" },
        { name: "Pay the claim", kind: "step", says: "" },
        { name: "Claim paid", kind: "end", says: "" },
      ],
      { min: 3, max: rules.main },
    ),
    branches: items(
      ["from", "says", "name", "to"],
      [{ from: "Receipts in order?", says: "No", name: "Ask the employee to fix them", to: "Check the receipts" }],
      { min: 0, max: rules.decisions },
    ),
  },
  variants: [],
  fit: fitQuestions,
  build: ({ steps, branches }, kit) => {
    const kinds = checkLine(steps)
    checkBranches(steps, kinds, branches)
    const main = steps.map(({ name }) => name.trim())
    const columnOf = (name: string) => main.indexOf(name)
    const sideOf = ({ from, to }: Branch): Side => (to !== "" && columnOf(to) < columnOf(from) ? "below" : "above")
    const above = branches.some((each) => sideOf(each) === "above")
    const below = branches.some((each) => sideOf(each) === "below")
    const rowOf = { above: 0, main: above ? 1 : 0, below: above ? 2 : 1 } as const
    const nodeOf = (name: string, kind: Kind, row: number, col: number) =>
      kit.part(
        "node",
        { name, text: name, kind, size: "detail", align: "center" },
        {
          sizing: { w: "fill", h: "fill", ...(kind === "decision" ? { minH: "{sizing.decision}" } : {}) },
          cell: { row, col },
        },
      )
    const linkOf = (from: string, to: string, direction: string, says = "") =>
      kit.part("arrow", { name: `${from} to ${to}`, from, to, direction, label: says.trim() })
    const turns = {
      below: { back: "left-up", on: "right-up", out: "down" },
      above: { back: "left-down", on: "right-down", out: "up" },
    }
    const children: Child[] = [
      ...steps.map(({ name }, at) => nodeOf(name.trim(), kinds[at]!, rowOf.main, at)),
      ...branches.map((each) =>
        nodeOf(each.name.trim(), each.to === "" ? "end" : "step", rowOf[sideOf(each)], columnOf(each.from)),
      ),
      ...main.slice(1).map((name, at) => linkOf(main[at]!, name, "right", steps[at]!.says)),
      ...branches.flatMap((each) => {
        const side = sideOf(each)
        const name = each.name.trim()
        const out = linkOf(each.from, name, turns[side].out, each.says)
        if (each.to === "") return [out]
        return [out, linkOf(name, each.to, columnOf(each.to) < columnOf(each.from) ? turns[side].back : turns[side].on)]
      }),
    ]
    return {
      type: "frame",
      name: "Flowchart",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns: kinds.map((kind) => ({ fr: shares[kind] })),
          rows: [...(above ? ["hug" as const] : []), "hug", ...(below ? ["hug" as const] : [])],
          gap: "{space.900}",
          padding: flat,
        },
      },
      children,
    }
  },
})
