import { advise, BlockPropertyError, gridMost, list, text, type Values, counts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, none, readTable, ruledRows, stacked, underRule } from "../../../families/tables/index.js"

const ownersRules = counts({ fewestRoles: 2, mostRoles: 6, fewestTasks: 2, mostTasks: 10 })
const roles = {
  R: "Responsible",
  A: "Accountable",
  C: "Consulted",
  I: "Informed",
} as const
type Letter = keyof typeof roles
const order = Object.keys(roles) as readonly Letter[]
const isLetter = (said: string): said is Letter => Object.hasOwn(roles, said)
const gutter = "{space.200}"
const band = "{space.150}"
const ownersBox = {
  x: 0,
  y: 0,
  w: "{layout.region.owners.w}",
  h: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
} as const

const advice = "Split the matrix by workstream across slides, with the same roles as columns."

const ownersProps = (rows: readonly (readonly string[])[]) => ({
  rows: list(
    list(text(""), [], gridMost.columns),
    rows,
    gridMost.rows,
    "rows of text cells: the header first with Task and then one role per column, then one row per task with R, A, C or I under each role that takes part, R/A where the accountable role also does the work, and an empty cell where a role takes no part",
  ),
})

type OwnersProps = Values<ReturnType<typeof ownersProps>>

function lettersOf(block: string, said: string): readonly Letter[] {
  const words = said
    .toUpperCase()
    .split(/[\s/,]+/u)
    .filter((word) => word !== "")
  if (!words.every(isLetter) || new Set(words).size !== words.length)
    throw new BlockPropertyError(
      "rows",
      `${block}: write R, A, C or I in a role's cell, R/A where the accountable role also does the work, or nothing where the role takes no part, not ${JSON.stringify(said)}.`,
    )
  return order.filter((letter) => words.includes(letter))
}

function ownersFrame(block: string, root: string, { rows }: OwnersProps, kit: Kit): LayoutFrame {
  const { header, body, names, rowNames } = readTable(block, rows, [], [], ["Header", "Key"])
  const count = header.length - 1
  if (count < 1)
    throw new BlockPropertyError("rows", `${block}: name at least one role in the header, after the tasks.`)
  if (count < ownersRules.fewestRoles)
    advise(
      "rows",
      "block-form",
      "One role leaves nothing to compare. Add the other roles, or give each action one owner and a date in a plan table.",
    )
  if (count > ownersRules.mostRoles)
    advise(
      "rows",
      "block-count",
      `${String(count)} roles are more than the ${String(ownersRules.mostRoles)} the matrix reads well with. Merge the roles that take the same part, or split the matrix across slides.`,
    )
  if (body.length < ownersRules.fewestTasks)
    advise("rows", "block-form", "Who takes part in one task reads better as a sentence. Add the other tasks.")
  if (body.length > ownersRules.mostTasks)
    advise(
      "rows",
      "block-count",
      `${String(body.length)} tasks are more than the ${String(ownersRules.mostTasks)} the matrix reads well with. ${advice}`,
    )
  const marked = body.map((row) => row.slice(1).map((said) => lettersOf(block, said)))
  marked.forEach((cells, at) => {
    const task = JSON.stringify(body[at]![0] ?? "")
    const accountable = cells.filter((letters) => letters.includes("A")).length
    if (accountable > 1)
      advise(
        "rows",
        "block-form",
        `${task} has ${String(accountable)} accountable roles, so no single role answers for it. Give each task one A, or split it into the parts each role answers for.`,
      )
    if (!cells.some((letters) => letters.includes("R")))
      advise(
        "rows",
        "block-form",
        `${task} has no R, so the matrix shows no role doing it. Mark the role that does it with R, or write R/A where the accountable role does it.`,
      )
  })
  const used = order.filter((letter) => marked.some((cells) => cells.some((letters) => letters.includes(letter))))
  const holder = (column: number, kind: "head" | "body", children: readonly Child[]): Child =>
    columnFrame(
      names[column] ?? "",
      {
        cell: { row: 0, col: column },
        sizing: { w: "fill", h: "fill" },
        gap: "{space.050}",
        padding: { t: kind === "head" ? 0 : band, r: column === 0 ? gutter : 0, b: band, l: 0 },
        align:
          column === 0
            ? kind === "head"
              ? "bottom-left"
              : "center-left"
            : kind === "head"
              ? "bottom-center"
              : "center-center",
      },
      children,
    )
  const heads = header.map((said, column) =>
    holder(column, "head", [
      column === 0
        ? kit.part("cell", { name: "Name", text: said, role: "head" })
        : kit.part("label", { name: "Name", text: said, size: "small", align: "center", emphasis: "muted" }),
    ]),
  )
  const task = (said: string) => [kit.part("cell", { name: "Name", text: said }, { sizing: { w: "fill", h: "hug" } })]
  const entry = (letters: readonly Letter[]): readonly Child[] =>
    letters.length === 0
      ? []
      : [
          kit.part("label", {
            name: "Letters",
            text: `**${letters.join("/")}**`,
            align: "center",
            emphasis: letters.includes("A") ? "emphasised" : "default",
          }),
        ]
  const key: Child = rowFrame(
    "Key",
    {
      sizing: { w: "fill", h: "hug" },
      gap: "{space.400}",
      padding: { ...none, b: "{space.400}" },
      align: "center-left",
    },
    used.map((letter) =>
      kit.part("label", {
        name: `Key: ${letter}`,
        text: `**${letter}** ${roles[letter]}`,
        size: "caption",
        fit: "hug",
      }),
    ),
  )
  const taskShare = kit.number("{layout.region.ownersTable.taskShare}")
  const taskFr = (count * taskShare) / (1 - taskShare)
  const grid = gridOf([{ fr: taskFr }, ...header.slice(1).map(() => ({ fr: 1 }))], 0, underRule)
  return {
    type: "frame",
    name: root,
    props: { box: ownersBox, sizing: { w: "fixed", h: "hug" }, layout: stacked },
    children: [
      key,
      ...ruledRows(kit, {
        header: heads,
        body: body.map((row, at) =>
          row.map((said, column) =>
            holder(column, "body", column === 0 ? task(said) : entry(marked[at]![column - 1]!)),
          ),
        ),
        rowNames,
        total: false,
        grid,
      }),
    ],
  }
}

export const ownersTable = defineBlock({
  name: "owners-table",
  evidence: ["Reporting lines, owners or handoffs"],
  purpose: "Show who does, approves and advises on each task.",
  guidance:
    "Tasks as rows, each an action that starts with a verb, and two to six roles, teams or organisations as columns. In each cell write R for the role that does the work, A for the one role that answers for it, C for a role consulted, I for one kept informed, R/A where the accountable role also does the work, and nothing where the role takes no part. Every task has at least one R and one A; leave the A out while it is not known, and the row shows no A. The block spells out the letters it uses in a key above the table. For one owner and a date per action use the plan table, and for the next few actions use next steps.",
  layout: "grid",
  minimum: { w: "{sizing.ownersTable.minimum.w}" },
  props: ownersProps([
    ["Task", "Operations", "Finance", "People", "Technology"],
    ["Set the pilot budget", "R", "A", "C", "C"],
    ["Choose the pilot stores", "A/R", "C", "", "I"],
    ["Hire and train store crews", "A", "I", "R", ""],
    ["Set up the delivery app", "C", "I", "", "A/R"],
    ["Report weekly results", "A", "R", "I", "C"],
  ]),
  variants: [],
  build: (props, kit) => ownersFrame("owners-table", "Owners", props, kit),
  advice,
})
