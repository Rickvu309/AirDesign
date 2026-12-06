import { BlockPropertyError, type Item, items, keysOf, counts, text } from "../block-props.js"
import { type Child, type LayoutFrame, columnFrame, originBox, rowFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { gridOf, ruledRows, underRule } from "./table.js"

type Decision = Item<"decision" | "options" | "decides" | "date">

const decisionRules = counts({ most: 7, fewestOptions: 2, mostOptions: 4 })
const gutter = "{space.200}"
const optionGap = "{gap.related}"
const naturalWidth = "{layout.region.body.w}"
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

function optionsFrame(decision: Decision, at: number, optionWidth: number, kit: Kit): LayoutFrame {
  const options = optionsOf(decision, at)
  const keys = keysOf(options.map(({ text }) => text))
  return columnFrame(
    optionsHead,
    {
      cell: { row: 0, col: heads.indexOf(optionsHead) },
      sizing: { w: "fill", h: "hug" },
      gap: "{space.100}",
      padding: cellPadding(optionsHead, "body"),
    },
    options.map(({ text, pick }, row) => {
      const name = `Option: ${keys[row]!}`
      if (!pick) return kit.part("cell", { name, text })
      return rowFrame(
        "Recommendation",
        { sizing: { w: "fill", h: "hug" }, gap: optionGap, align: "center-left", wrap: true },
        [
          kit.part(
            "cell",
            { name, text, emphasis: "emphasised" },
            { sizing: { w: "hug", h: "hug", maxW: optionWidth } },
          ),
          kit.part("tag", { name: recommended, text: recommended, emphasis: "emphasised" }),
        ],
      )
    }),
  )
}

const deciderOf = (decision: Decision) => (decision.decides.trim() === "" ? noDecider : decision.decides.trim())
const dateOf = (decision: Decision) => (decision.date.trim() === "" ? noDate : decision.date.trim())

function holder(head: Head, kind: "head" | "body", children: readonly Child[]): LayoutFrame {
  return columnFrame(
    head,
    {
      cell: { row: 0, col: heads.indexOf(head) },
      sizing: { w: "fill", h: "fill" },
      gap: "{space.100}",
      padding: cellPadding(head, kind),
      align: kind === "head" ? "bottom-left" : "top-left",
    },
    children,
  )
}

function decisionsTable(title: string, decisions: readonly Decision[], kit: Kit, width: number): LayoutFrame {
  const optionsShare =
    1 -
    kit.number("{layout.region.decisionsNeeded.decisionShare}") -
    2 * kit.number("{layout.region.decisionsNeeded.metaShare}")
  const grid = gridOf(
    [
      { fr: "{layout.region.decisionsNeeded.decisionShare}" },
      { fr: optionsShare },
      { fr: "{layout.region.decisionsNeeded.metaShare}" },
      { fr: "{layout.region.decisionsNeeded.metaShare}" },
    ],
    0,
    underRule,
  )
  const badgeWidth = kit.labelSize(recommended, "label").w + 2 * kit.number("{part.tag.inset.x}")
  const optionWidth = Math.floor(width * optionsShare - 2 * kit.number(gutter) - kit.number(optionGap) - badgeWidth)
  return columnFrame("Decisions", { box: originBox(naturalWidth, 0), sizing: { w: "fixed", h: "hug" } }, [
    ...(title === "" ? [] : [kit.part("header", { name: "Title", text: title })]),
    ...ruledRows(kit, {
      header: heads.map((head) => holder(head, "head", [kit.part("cell", { name: "Name", text: head, role: "head" })])),
      body: decisions.map((decision, index) => [
        holder(statementHead, "body", [
          kit.part("label", { name: "Words", text: decision.decision, table: "body", weight: "bold" }),
        ]),
        optionsFrame(decision, index + 1, optionWidth, kit),
        holder(deciderHead, "body", [kit.part("cell", { name: "Words", text: deciderOf(decision) })]),
        holder(dateHead, "body", [kit.part("cell", { name: "Words", text: dateOf(decision) })]),
      ]),
      rowNames: keysOf(decisions.map(({ decision }) => decision)).map((key) => `Decision: ${key}`),
      total: false,
      grid,
    }),
  ])
}

export const decisionsNeeded = defineBlock({
  name: "decisions-needed",
  need: "plan",
  purpose: "Ask a group to decide.",
  guidance:
    "State each decision so the group can answer it, and hold only items that need a decision. Write the options one to a line, two to four of them, and start the one you recommend with + ; leave every option unmarked while the choice is open. Name who decides, a person or body with the authority, and the meeting or date it is needed by. Seven decisions is the most.",
  layout: "sequence",
  minimum: { w: "{sizing.decisionsNeeded.minimum.w}" },
  fitWidth: true,
  props: {
    title: text("Decisions needed"),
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
  build: ({ title, decisions }, kit, _form, width) => {
    if (decisions.length > decisionRules.most)
      throw new BlockPropertyError(
        "decisions",
        `decisions-needed: ask for at most ${String(decisionRules.most)} decisions. ${advice}`,
      )
    return decisionsTable(
      title.trim(),
      decisions,
      kit,
      Math.max(kit.number("{sizing.decisionsNeeded.minimum.w}"), width ?? kit.number(naturalWidth)),
    )
  },
  advice,
})
