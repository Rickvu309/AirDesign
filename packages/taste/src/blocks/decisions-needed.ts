import type { Theme, TreeNode, Variables } from "@airdesign/doom"

import { BlockPropertyError, blockRules, type Item, items, keysOf } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/definition.js"
import { defineBlock, type Room } from "./definition.js"
import { laidOut } from "./laid-out.js"
import { gridOf, ruledRows, shared, stacked, underRule } from "./table.js"

type Decision = Item<"decision" | "options" | "decides" | "date">

const decisionRules = blockRules({
  most: 7,
  fewestOptions: 2,
  mostOptions: 4,
  decisionShare: 0.195,
  metaShare: 0.165,
})
const bodyBox = { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false } as const
const gutter = "{space.200}"
const noDecider = "Decision maker to be confirmed"
const noDate = "Date to be agreed"
const recommended = "Recommended"
const picked = /^\+\s*(.*)$/u

const heads = ["Decision", "Options", "Decides", "Needed by"] as const
const [statementHead, optionsHead, deciderHead, dateHead] = heads
type Head = (typeof heads)[number]

const advice =
  "Keep the decisions this meeting must take and move the rest to a backup slide or the next meeting, in the same order."

function optionsOf(decision: Decision, at: number) {
  const lines = decision.options
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
  const options = lines.map((line) => {
    const [, said = ""] = picked.exec(line) ?? []
    return { text: said === "" ? line : said, pick: picked.test(line) }
  })
  const named = JSON.stringify(decision.decision)
  if (options.length < decisionRules.fewestOptions)
    throw new BlockPropertyError(
      "decisions",
      `decisions-needed: give decision ${String(at)} (${named}) at least ${String(decisionRules.fewestOptions)} options, one a line, or "Approve" and "Decline" when it is a yes-or-no approval.`,
    )
  if (options.length > decisionRules.mostOptions)
    throw new BlockPropertyError(
      "decisions",
      `decisions-needed: show at most ${String(decisionRules.mostOptions)} options for decision ${String(at)} (${named}). Keep the one you recommend and its closest alternative, and move the rest to a backup slide.`,
    )
  if (options.filter(({ pick }) => pick).length > 1)
    throw new BlockPropertyError(
      "decisions",
      `decisions-needed: recommend one option for decision ${String(at)} (${named}) by starting it with +, or none while the choice is open.`,
    )
  const empty = options.find(({ text }) => text === "")
  if (empty !== undefined)
    throw new BlockPropertyError(
      "decisions",
      `decisions-needed: write every option of decision ${String(at)} (${named}).`,
    )
  return options
}

const cellPadding = (head: Head, kind: "head" | "body") =>
  ({
    t: kind === "head" ? gutter : "{space.150}",
    r: gutter,
    b: "{space.150}",
    l: head === statementHead ? 0 : gutter,
  }) as const

function optionsFrame(decision: Decision, at: number, kit: Kit): LayoutFrame {
  const options = optionsOf(decision, at)
  const keys = keysOf(options.map(({ text }) => text))
  const marked = options.some(({ pick }) => pick)
  return {
    type: "frame",
    name: optionsHead,
    props: {
      cell: { row: 0, col: heads.indexOf(optionsHead) },
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "grid",
        columns: marked ? ["hug", { fr: 1 }] : [{ fr: 1 }],
        rows: options.map(() => "hug" as const),
        gap: "{gap.related}",
        padding: cellPadding(optionsHead, "body"),
      },
    },
    children: options.flatMap(({ text, pick }, row) =>
      pick
        ? [
            kit.part(
              "tag",
              { name: recommended, text: recommended, emphasis: "emphasised" },
              { cell: { row, col: 0 } },
            ),
            kit.part(
              "cell",
              { name: `Option: ${keys[row]!}`, text, emphasis: "emphasised" },
              { cell: { row, col: 1 } },
            ),
          ]
        : [kit.part("cell", { name: `Option: ${keys[row]!}`, text }, { cell: { row, col: marked ? 1 : 0 } })],
    ),
  }
}

const deciderOf = (decision: Decision) => (decision.decides.trim() === "" ? noDecider : decision.decides.trim())
const dateOf = (decision: Decision) => (decision.date.trim() === "" ? noDate : decision.date.trim())

function holder(head: Head, kind: "head" | "body", children: readonly Child[]): LayoutFrame {
  return {
    type: "frame",
    name: head,
    props: {
      cell: { row: 0, col: heads.indexOf(head) },
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "column",
        gap: "{space.100}",
        padding: cellPadding(head, kind),
        align: kind === "head" ? "bottom-left" : "top-left",
      },
    },
    children,
  }
}

function decisionsTable(decisions: readonly Decision[], kit: Kit): LayoutFrame {
  const shares = [
    decisionRules.decisionShare,
    1 - decisionRules.decisionShare - 2 * decisionRules.metaShare,
    decisionRules.metaShare,
    decisionRules.metaShare,
  ]
  const grid = gridOf(shared(shares), 0, underRule)
  return {
    type: "frame",
    name: "Decisions",
    props: { box: bodyBox, sizing: { w: "fixed", h: "hug" }, layout: stacked },
    children: ruledRows(kit, {
      header: heads.map((head) => holder(head, "head", [kit.part("cell", { name: "Name", text: head, role: "head" })])),
      body: decisions.map((decision, index) => [
        holder(statementHead, "body", [kit.part("cell", { name: "Words", text: decision.decision, weight: "bold" })]),
        optionsFrame(decision, index + 1, kit),
        holder(deciderHead, "body", [kit.part("cell", { name: "Words", text: deciderOf(decision) })]),
        holder(dateHead, "body", [kit.part("cell", { name: "Words", text: dateOf(decision) })]),
      ]),
      rowNames: keysOf(decisions.map(({ decision }) => decision)).map((key) => `Decision: ${key}`),
      total: false,
      grid,
    }),
  }
}

function fitDecisions(tree: TreeNode, theme: Theme, variables: Variables, room: Room) {
  const h = Number(variables["layout.region.body.h"])
  const drawn = laidOut(tree, theme, h, room)
  if (drawn === undefined || drawn.box.h <= h) return
  throw new BlockPropertyError(
    "decisions",
    `decisions-needed: the decisions need ${String(Math.ceil(drawn.box.h))} px and a slide's body holds ${String(Math.floor(h))} px. ${advice}`,
  )
}

export const decisionsNeeded = defineBlock({
  name: "decisions-needed",
  need: "plan",
  purpose: "Ask a group to decide.",
  guidance:
    "State each decision so the group can answer it, and hold only items that need a decision. Write the options one to a line, two to four of them, and start the one you recommend with + ; leave every option unmarked while the choice is open. Name who decides, a person or body with the authority, and the meeting or date it is needed by. Seven decisions is the most.",
  layout: "sequence",
  minimum: blockRules({ w: 1112 }),
  props: {
    decisions: items(
      ["decision", "options", "decides", "date"],
      [
        {
          decision: "Fund the Benelux launch",
          options: "+ $14M for 40 stores\n$9M for 25 stores\nNo launch before 2028",
          decides: "Board",
          date: "26 Feb 2027",
        },
        {
          decision: "Set the margin that opens Germany",
          options: "4% store margin\n+ 6% store margin\n8% store margin",
          decides: "Board",
          date: "26 Feb 2027",
        },
        {
          decision: "Choose the Benelux delivery model",
          options: "+ Own hub near Antwerp\nThird-party logistics\nShared Nordic hub",
          decides: "Jonas, COO",
          date: "12 Mar 2027",
        },
      ],
      { min: 1, max: 12 },
    ),
  },
  variants: [],
  build: ({ decisions }, kit) => {
    if (decisions.length > decisionRules.most)
      throw new BlockPropertyError(
        "decisions",
        `decisions-needed: ask for at most ${String(decisionRules.most)} decisions. ${advice}`,
      )
    return decisionsTable(decisions, kit)
  },
  fit: fitDecisions,
})
