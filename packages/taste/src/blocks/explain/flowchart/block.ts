import { pastMost, advise, BlockPropertyError, type Item, items, keysOf, counts, quote } from "../../../tree/index.js"
import { type Child, gridFrame, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ main: 6, decisions: 4, widest: 12 })

type Step = Item<"name" | "kind" | "says">
type Branch = Item<"from" | "says" | "name" | "to">
type Kind = "start" | "step" | "decision" | "end"
type Side = "above" | "below"

const kindsOnLine: readonly string[] = ["start", "step", "decision", "end"]
const shares: Readonly<Record<Kind, `{${string}}`>> = {
  start: "{layout.region.flowchart.eventShare}",
  end: "{layout.region.flowchart.eventShare}",
  step: "{layout.region.flowchart.stepShare}",
  decision: "{layout.region.flowchart.decisionShare}",
}
const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `flowchart: ${note}`)
}

function checkLine(steps: readonly Step[]): readonly Kind[] {
  const kinds = steps.map(({ name, kind }) => {
    if (name.trim() === "") refuse("steps", "name every step")
    if (!kindsOnLine.includes(kind))
      refuse("steps", `${name} must be a start, step, decision or end, not ${quote(kind)}`)
    return kind as Kind
  })
  if (kinds[0] !== "start") refuse("steps", "begin the main line with its start")
  if (kinds.at(-1) !== "end") refuse("steps", "end the main line with its end")
  if (kinds.slice(1, -1).some((kind) => kind === "start" || kind === "end"))
    refuse("steps", "a flowchart has one start and its main line one end; put other ends on branches")
  if (steps.length > rules.widest)
    refuse(
      "steps",
      `${String(steps.length)} steps do not fit on one line; ${String(rules.widest)} is the most it holds`,
    )
  const decisions = kinds.filter((kind) => kind === "decision").length
  if (decisions === 0)
    advise(
      "steps",
      "block-form",
      "no step is a decision, so nothing branches. For steps in order without one, use the process flow block.",
    )
  const fix = "Split the procedure across slides at a decision."
  pastMost("steps", steps.length, rules.main, { things: "steps on the main line", reads: "a flowchart", fix })
  pastMost("steps", decisions, rules.decisions, { things: "decisions", reads: "a flowchart", fix })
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
  if (twice !== undefined) refuse("branches", `two nodes are named ${quote(twice)}; give each node its own name`)
  for (const { from, says, name, to } of branches) {
    const at = main.indexOf(from)
    if (at === -1 || kinds[at] !== "decision") refuse("branches", `${from} is no decision on the main line`)
    if (name.trim() === "") refuse("branches", `name the step after ${from}`)
    if (says.trim() === "") refuse("branches", `${from} to ${name}: say the answer this exit stands for, such as "No"`)
    if (says.trim() === steps[at]!.says.trim())
      refuse("branches", `${from}: each exit stands for a different answer, but both say ${quote(says)}`)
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

export const flowchart = defineBlock({
  name: "flowchart",
  evidence: ["Branches, choices or approvals between steps"],
  purpose: "Show a procedure that branches at yes-or-no decisions.",
  guidance:
    "List the main line in order, from its start to its end; write each decision as a question and give the answer that leads on. Give every decision one branch for its other answer: a branch step returns to an earlier step, rejoins a later one, or ends the flow when it goes nowhere.",
  layout: "grid",
  minimum: { w: "{sizing.flowchart.minimum.w}" },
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
      { min: 3, max: rules.main, deferMax: true },
    ),
    branches: items(
      ["from", "says", "name", "to"],
      [{ from: "Receipts in order?", says: "No", name: "Ask the employee to fix them", to: "Check the receipts" }],
      { min: 0, max: rules.decisions, deferMax: true },
    ),
  },
  variants: [],
  build: ({ steps, branches }, kit) => {
    const kinds = checkLine(steps)
    checkBranches(steps, kinds, branches)
    const main = steps.map(({ name }) => name.trim())
    const columnOf = (name: string) => main.indexOf(name)
    const sideOf = ({ from, to }: Branch): Side => (to !== "" && columnOf(to) < columnOf(from) ? "below" : "above")
    const above = branches.some((each) => sideOf(each) === "above")
    const below = branches.some((each) => sideOf(each) === "below")
    const mainRow = above ? 2 : 0
    const rowOf = { above: 0, main: mainRow, below: mainRow + 2 }
    const gap = kit.number("{layout.region.flowchart.gap}")
    const labeled = branches.length
    const unlabeled = steps.length - 1 - labeled
    const extra = Math.min(kit.number("{space.600}"), (gap * unlabeled) / (2 * labeled))
    const branchGap = { px: gap }
    const named = [...main, ...branches.map(({ name }) => name.trim())]
    const keyed = keysOf(named)
    const keys = new Map(named.map((name, at) => [name, keyed[at]!]))
    const keyOf = (name: string) => keys.get(name.trim())!
    const nodeOf = (name: string, kind: Kind, row: number, col: number) =>
      kit.part(
        "node",
        {
          name: keyOf(name),
          text: name,
          textPart: "label",
          kind: kind === "end" ? "start" : kind,
          size: "detail",
          align: "center",
        },
        {
          sizing: {
            w: "fill",
            h: "fill",
            ...(kind === "decision" ? { minH: "{sizing.decision}" } : {}),
            ...(row !== rowOf.main && labeled === 1 ? { minH: gap } : {}),
          },
          cell: { row, col: col * 2 },
        },
      )
    const linkOf = (from: string, to: string, direction: string, says = "") =>
      kit.part("arrow", {
        name: `${keyOf(from)} to ${keyOf(to)}`,
        from: keyOf(from),
        to: keyOf(to),
        direction,
        label: says.trim(),
      })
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
    return gridFrame(
      "Flowchart",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        columns: kinds.flatMap((kind, at) => [
          { fr: shares[kind] },
          ...(at === kinds.length - 1
            ? []
            : [{ px: kind === "decision" ? gap + extra : gap - (extra * labeled) / unlabeled }]),
        ]),
        rows: [...(above ? ["hug" as const, branchGap] : []), "hug", ...(below ? [branchGap, "hug" as const] : [])],
      },
      children,
    )
  },
})
