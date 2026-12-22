import {
  advise,
  BlockPropertyError,
  counts,
  filled,
  gridMost,
  type Item,
  items,
  keysOf,
  quote,
} from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, noPadding, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, ruledRows, shared } from "../../../families/tables/index.js"

const rules = counts({ fewest: 2, most: 5 })
const inside = { t: "{inset.text}", r: "{inset.text}", b: "{inset.text}", l: "{inset.text}" } as const
const bare = /^[0-9$€£¥.]/u

const tracks = [
  { column: "aspect", fr: "{layout.region.beforeAndAfter.aspectShare}" },
  { column: "before", fr: 1 },
  { column: "gutter", fr: "{layout.region.beforeAndAfter.gutterShare}" },
  { column: "after", fr: 1 },
  { column: "change", fr: "{layout.region.beforeAndAfter.changeShare}" },
] as const

type Column = (typeof tracks)[number]["column"]
type State = Extract<Column, "before" | "after">

const columnOf = (column: Column) => tracks.findIndex((track) => track.column === column)

const pairedOf = (changed: boolean) =>
  gridOf(
    shared(tracks.filter(({ column }) => changed || column !== "change").map(({ fr }) => fr)),
    "{inset.text}",
    (kind) => (kind === "head" ? { ...noPadding, b: "{space.150}" } : noPadding),
  )

const stacked = (gap: `{${string}}`) => ({ mode: "column", gap, padding: noPadding, align: "top-left" }) as const
const held = { mode: "column", gap: "{gap.related}", padding: inside, align: "top-left" } as const
const said = (kit: Kit, words: string) =>
  words.trim() === "" ? [] : [kit.part("cell", { name: "Words", text: words })]

const headings = {
  Before: { column: "before", align: "left" },
  After: { column: "after", align: "left" },
  Change: { column: "change", align: "right" },
} as const

function headingOf(kit: Kit, name: keyof typeof headings, words: string): LayoutFrame {
  const { column, align } = headings[name]
  return columnFrame(
    name,
    {
      cell: { row: 0, col: columnOf(column) },
      sizing: { w: "fill", h: "hug" },
      padding: { ...noPadding, l: "{inset.text}" },
    },
    [kit.part("label", { name: `${name} state`, text: words, align })],
  )
}

function besideOf(name: string, column: Column, content: readonly Child[]): LayoutFrame {
  return columnFrame(
    name,
    {
      cell: { row: 0, col: columnOf(column) },
      sizing: { w: "fill", h: "hug" },
      padding: { ...noPadding, t: "{inset.text}" },
    },
    content,
  )
}

function changeOf(kit: Kit, aspect: string, change: string): readonly Child[] {
  const words = change.trim()
  if (words === "") return []
  if (bare.test(words))
    advise(
      "aspects",
      "block-words",
      `the change ${quote(words)} has no sign, so a reader cannot tell a rise from a fall. Write it as "+24 pts" or "−18% of stock", or say it in words.`,
    )
  return [
    besideOf(`${aspect} change`, "change", [
      kit.part("delta", { name: "Amount", wording: words, align: "right", treatment: "table" }),
    ]),
  ]
}

function panelOf(kit: Kit, name: string, state: State, content: readonly Child[]): Child {
  return kit.part(
    "card",
    { name: `${name} ${state}` },
    { cell: { row: 0, col: columnOf(state) }, sizing: { w: "fill", h: "fill" }, layout: held, children: content },
  )
}

function cellsOf(
  kit: Kit,
  { name, before, after, change }: Item<"name" | "before" | "after" | "change">,
  key: string,
): readonly Child[] {
  return [
    besideOf(`${key} aspect`, "aspect", [kit.part("cell", { name: "Name", text: name.trim(), weight: "bold" })]),
    panelOf(kit, key, "before", said(kit, before)),
    panelOf(kit, key, "after", said(kit, after)),
    ...changeOf(kit, key, change),
  ]
}

export const beforeAndAfter = defineBlock({
  name: "before-and-after",
  evidence: ["Photos or accounts of one subject at two times"],
  purpose: "Show one subject before and after.",
  guidance:
    'One subject in two states, never two competing options: those go to the comparison block. Name each state in earlier and later, with its date where that matters; the earlier state sits on the left. Give each aspect of the change its own row, with its before and its after on one line, and write the two states in one grammatical form down each column. Leave a state empty while it is not known: its panel stays empty. Write each change as a signed amount with its unit, such as "+24 pts" or "−18% of stock", or in words where there is no number; the block writes it in its own column under the heading you set in change. Leave a change empty and its cell stays empty, with the arrow carrying the change; when no aspect has a change, the block draws no change column. Two to five aspects read best, and more rows than a slide\'s body holds are refused: cut to the aspects the change turns on, or split them across slides under the same headings in the same order.',
  layout: "grid",
  minimum: { w: "{sizing.beforeAndAfter.minimum.w}" },
  props: {
    earlier: filled("Field service today", "the earlier state's heading, with its date where that matters"),
    later: filled("Field service, target 2028", "the later state's heading, with its date where that matters"),
    change: filled("Change", "the change column's heading"),
    aspects: items(
      ["name", "before", "after", "change"],
      [
        {
          name: "Dispatch",
          before: "Branch planners assign jobs overnight",
          after: "One system assigns jobs as calls arrive",
          change: "Same day",
        },
        {
          name: "First visits",
          before: "61% of jobs close on the first visit",
          after: "85% of jobs close on the first visit",
          change: "+24 pts",
        },
        {
          name: "Van stock",
          before: "Each van holds $11k of parts",
          after: "Each van holds $9k of parts",
          change: "−18% of stock",
        },
        {
          name: "Jobs a day",
          before: "Each van runs 4.1 jobs a day",
          after: "Each van runs 5.6 jobs a day",
          change: "+1.5 jobs",
        },
      ],
      { min: 1, max: gridMost.rows, best: "2 to 5" },
    ),
  },
  renamed: { before: "earlier", after: "later" },
  variants: [],
  build: ({ earlier, later, change, aspects }, kit) => {
    const names = aspects.map(({ name }) => name.trim())
    const twice = names.find((name, at) => names.indexOf(name) !== at)
    if (twice !== undefined)
      advise(
        "aspects",
        "block-form",
        `two aspects are named ${quote(twice)}, so a reader cannot tell them apart. Name each aspect once.`,
      )
    if (aspects.length < rules.fewest || aspects.length > rules.most)
      advise(
        "aspects",
        "block-count",
        aspects.length < rules.fewest
          ? "1 aspect makes a thin before and after; it reads best with two to five. Add another, or state the change in a sentence."
          : `${String(aspects.length)} aspects are more than the ${String(rules.most)} a before and after reads well with. Keep the aspects the change turns on, or split them across slides under the same headings.`,
      )
    const blank = names.findIndex((name) => name === "")
    if (blank >= 0)
      throw new BlockPropertyError(
        "aspects",
        `before-and-after: aspect ${String(blank + 1)} has no name. Name the aspect the row compares.`,
      )
    const keys = keysOf(names, (at) => `Aspect ${String(at + 1)}`, ["Header", "Rows"])
    const changed = aspects.some((aspect) => aspect.change.trim() !== "")
    const [header, ...rows] = ruledRows(kit, {
      header: [
        headingOf(kit, "Before", earlier),
        headingOf(kit, "After", later),
        ...(changed ? [headingOf(kit, "Change", change)] : []),
      ],
      body: aspects.map((aspect, at) => cellsOf(kit, aspect, keys[at]!)),
      rowNames: keys,
      total: false,
      grid: pairedOf(changed),
      separator: "space",
      arrow: (at) => {
        const key = keys[at]!
        return { name: `${key} arrow`, from: `${key} before`, to: `${key} after` }
      },
    })
    return {
      type: "frame",
      name: "Before and after",
      props: {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        layout: stacked("{gap.group}"),
      },
      children: [
        header,
        {
          type: "frame",
          name: "Rows",
          props: { sizing: { w: "fill", h: "hug" }, layout: stacked("{space.150}") },
          children: rows,
        },
      ],
    }
  },
  advice:
    "Keep the aspects the change turns on, or split them across slides under the same headings in the same order.",
})
