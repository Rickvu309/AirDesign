import { advise, BlockPropertyError, type Item, items, keysOf, counts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, ruledRows, stacked, underRule } from "../../../families/tables/index.js"

type Decision = Item<"decision" | "options" | "decides" | "date">

const decisionRules = counts({ most: 7, fewestOptions: 2, mostOptions: 4 })
const bodyBox = { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false } as const
const gutter = "{space.200}"
const recommended = "Recommended"
const picked = /^\+\s*(?!\s)(.*)$/u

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
  const picks = options.filter(({ pick }) => pick).length
  if (options.length === 0)
    throw new BlockPropertyError(
      "decisions",
      `decisions-needed: give decision ${String(at)} (${named}) its options, one a line, or "Approve" and "Decline" when it is a yes-or-no approval.`,
    )
  if (options.length < decisionRules.fewestOptions)
    advise(
      "decisions",
      "block-count",
      `decision ${String(at)} (${named}) has one option, which leaves nothing to choose. Add the alternative, or "Approve" and "Decline" when it is a yes-or-no approval.`,
    )
  if (options.length > decisionRules.mostOptions)
    advise(
      "decisions",
      "block-count",
      `decision ${String(at)} (${named}) has ${String(options.length)} options, more than the ${String(decisionRules.mostOptions)} that read well. Keep the one you recommend and its closest alternatives, and move the rest to a backup slide.`,
    )
  if (picks > 1)
    advise(
      "decisions",
      "block-form",
      `decision ${String(at)} (${named}) recommends ${String(picks)} options. Start only the one you recommend with +, or none while the choice is open.`,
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

function optionsFrame(shown: readonly Head[], decision: Decision, at: number, kit: Kit): LayoutFrame {
  const options = optionsOf(decision, at)
  const keys = keysOf(options.map(({ text }) => text))
  const marked = options.some(({ pick }) => pick)
  const tags = keysOf(options.map(({ pick }) => (pick ? recommended : "")))
  return gridFrame(
    optionsHead,
    {
      cell: { row: 0, col: shown.indexOf(optionsHead) },
      sizing: { w: "fill", h: "hug" },
      columns: marked ? ["hug", { fr: 1 }] : [{ fr: 1 }],
      rows: options.map(() => "hug" as const),
      gap: "{gap.related}",
      padding: cellPadding(optionsHead, "body"),
    },
    options.flatMap(({ text, pick }, row) =>
      pick
        ? [
            kit.part("tag", { name: tags[row]!, text: recommended, emphasis: "emphasised" }, { cell: { row, col: 0 } }),
            kit.part(
              "cell",
              { name: `Option: ${keys[row]!}`, text, emphasis: "emphasised" },
              { cell: { row, col: 1 } },
            ),
          ]
        : [kit.part("cell", { name: `Option: ${keys[row]!}`, text }, { cell: { row, col: marked ? 1 : 0 } })],
    ),
  )
}

const said = (kit: Kit, words: string) =>
  words.trim() === "" ? [] : [kit.part("cell", { name: "Words", text: words.trim() })]

function holder(shown: readonly Head[], head: Head, kind: "head" | "body", children: readonly Child[]): LayoutFrame {
  return columnFrame(
    head,
    {
      cell: { row: 0, col: shown.indexOf(head) },
      sizing: { w: "fill", h: "fill" },
      gap: "{space.100}",
      padding: cellPadding(head, kind),
      align: kind === "head" ? "bottom-left" : "top-left",
    },
    children,
  )
}

function decisionsTable(decisions: readonly Decision[], kit: Kit): LayoutFrame {
  const filled = (field: "decides" | "date") => decisions.some((decision) => decision[field].trim() !== "")
  const shown = heads.filter(
    (head) => (head !== deciderHead || filled("decides")) && (head !== dateHead || filled("date")),
  )
  const decisionShare = kit.number("{layout.region.decisionsNeeded.decisionShare}")
  const metaShare = kit.number("{layout.region.decisionsNeeded.metaShare}")
  const shares: Readonly<Record<Head, number>> = {
    [statementHead]: decisionShare,
    [optionsHead]: 1 - decisionShare - (shown.length - 2) * metaShare,
    [deciderHead]: metaShare,
    [dateHead]: metaShare,
  }
  const grid = gridOf(
    shown.map((head) => ({ fr: shares[head] })),
    0,
    underRule,
  )
  const cell = (head: Head, words: string) =>
    shown.includes(head) ? [holder(shown, head, "body", said(kit, words))] : []
  return {
    type: "frame",
    name: "Decisions",
    props: { box: bodyBox, sizing: { w: "fixed", h: "hug" }, layout: stacked },
    children: ruledRows(kit, {
      header: shown.map((head) =>
        holder(shown, head, "head", [kit.part("cell", { name: "Name", text: head, role: "head" })]),
      ),
      body: decisions.map((decision, index) => [
        holder(shown, statementHead, "body", [
          kit.part("label", { name: "Words", text: decision.decision, table: "body", weight: "bold" }),
        ]),
        optionsFrame(shown, decision, index + 1, kit),
        ...cell(deciderHead, decision.decides),
        ...cell(dateHead, decision.date),
      ]),
      rowNames: keysOf(decisions.map(({ decision }) => decision)).map((key) => `Decision: ${key}`),
      total: false,
      grid,
    }),
  }
}

export const decisionsNeeded = defineBlock({
  name: "decisions-needed",
  evidence: ["A proposed decision and its reasons"],
  purpose: "Ask a group to decide.",
  guidance:
    "State each decision so the group can answer it, and hold only items that need a decision. Write the options one to a line, two to four of them, and start the one you recommend with + ; leave every option unmarked while the choice is open. Name who decides, a person or body with the authority, and the meeting or date it is needed by. Leave who decides or the date empty while it is not known: the cell stays empty, and a column no decision fills is left out. The block reads best with seven decisions or fewer.",
  layout: "sequence",
  minimum: { w: "{sizing.decisionsNeeded.minimum.w}" },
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
      advise(
        "decisions",
        "block-count",
        `${String(decisions.length)} decisions are more than the ${String(decisionRules.most)} one slide reads well with. ${advice}`,
      )
    const unstated = decisions.findIndex(({ decision }) => decision.trim() === "")
    if (unstated >= 0)
      throw new BlockPropertyError(
        "decisions",
        `decisions-needed: state decision ${String(unstated + 1)} as the question the group answers.`,
      )
    return decisionsTable(decisions, kit)
  },
  advice,
})
