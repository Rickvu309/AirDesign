import type { Theme, TreeNode, Variables } from "@airdesign/doom"
import { BlockPropertyError, blockRules, filled, type Item, items } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/definition.js"
import { defineBlock } from "./definition.js"
import { laidOut } from "./laid-out.js"

const rules = blockRules({ aspectShare: 0.36, gutterShare: 0.1, changeShare: 0.26 })

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const inside = { t: "{inset.text}", r: "{inset.text}", b: "{inset.text}", l: "{inset.text}" } as const
const unknown = "To be agreed"
const signed = /^[-+−]\s*\S/u

const tracks = [
  { column: "aspect", fr: rules.aspectShare },
  { column: "before", fr: 1 },
  { column: "gutter", fr: rules.gutterShare },
  { column: "after", fr: 1 },
  { column: "change", fr: rules.changeShare },
] as const

type Column = (typeof tracks)[number]["column"]
type State = Extract<Column, "before" | "after">

const columnOf = (column: Column) => tracks.findIndex((track) => track.column === column)

const paired = {
  mode: "grid",
  columns: tracks.map(({ fr }) => ({ fr })),
  rows: ["hug"],
  gap: "{inset.text}",
  padding: flat,
} as const

const stacked = (gap: `{${string}}`) => ({ mode: "column", gap, padding: flat, align: "top-left" }) as const
const held = { mode: "column", gap: "{gap.related}", padding: inside, align: "top-left" } as const
const said = (words: string) => (words.trim() === "" ? unknown : words)

function headingOf(kit: Kit, name: "Before" | "After", words: string): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      cell: { row: 0, col: columnOf(name === "Before" ? "before" : "after") },
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: 0, padding: { ...flat, l: "{inset.text}" }, align: "top-left" },
    },
    children: [kit.part("label", { name: `${name} state`, text: words })],
  }
}

function besideOf(name: string, column: Column, content: readonly Child[]): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      cell: { row: 0, col: columnOf(column) },
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: 0, padding: { ...flat, t: "{inset.text}" }, align: "top-left" },
    },
    children: content,
  }
}

function changeOf(kit: Kit, aspect: string, change: string): Child {
  const words = change.trim()
  if (words !== "" && !signed.test(words))
    throw new BlockPropertyError(
      "aspects",
      `before-and-after: the change "${words}" needs a sign. Write how much changed as "+24 pts" or "−18%", or leave it empty and let the arrow carry the change.`,
    )
  return besideOf(`${aspect} change`, "change", [kit.part("cell", { name: "Amount", text: words, align: "end" })])
}

function panelOf(kit: Kit, name: string, state: State, content: readonly Child[]): Child {
  return kit.part(
    "card",
    { name: `${name} ${state}` },
    { cell: { row: 0, col: columnOf(state) }, sizing: { w: "fill", h: "fill" }, layout: held, children: content },
  )
}

function rowOf(kit: Kit, { name, before, after, change }: Item<"name" | "before" | "after" | "change">): LayoutFrame {
  const aspect = name.trim()
  return {
    type: "frame",
    name: aspect,
    props: { sizing: { w: "fill", h: "hug" }, layout: paired },
    children: [
      besideOf(`${aspect} aspect`, "aspect", [kit.part("cell", { name: "Name", text: aspect, weight: "bold" })]),
      panelOf(kit, aspect, "before", [kit.part("cell", { name: "Words", text: said(before) })]),
      panelOf(kit, aspect, "after", [kit.part("cell", { name: "Words", text: said(after) })]),
      changeOf(kit, aspect, change),
      kit.part("arrow", { name: `${aspect} arrow`, from: `${aspect} before`, to: `${aspect} after` }),
    ],
  }
}

function fitPairs(tree: TreeNode, theme: Theme, variables: Variables) {
  const h = Number(variables["layout.region.body.h"])
  const drawn = laidOut(tree, theme, h)
  if (drawn !== undefined && drawn.box.h > h)
    throw new BlockPropertyError(
      "aspects",
      `before-and-after: the headings and these aspects need ${String(Math.ceil(drawn.box.h))} px and a slide's body holds ${String(Math.floor(h))} px. Keep the aspects the change turns on, or split them across slides under the same headings in the same order.`,
    )
}

export const beforeAndAfter = defineBlock({
  name: "before-and-after",
  need: "compare",
  purpose: "Show one subject before and after.",
  guidance:
    'One subject in two states, never two competing options: those go to the comparison block. Name each state, with its date where that matters, and keep the earlier state on the left. Give each aspect of the change its own row, with its before and its after on one line, and write the two states in one grammatical form down each column. Write a state that is not yet decided as "To be agreed", never as nothing. Start a change with + or − and the block writes it in its own column beside the row, where the two states can be read against each other; leave it empty and the arrow carries the change. More than five aspects, or more rows than a slide\'s body holds, are refused: cut to the aspects the change turns on, or split them across slides under the same headings in the same order.',
  layout: "grid",
  minimum: blockRules({ w: 1008 }),
  props: {
    before: filled("Field service today", "the earlier state's heading, with its date where that matters"),
    after: filled("Field service, target 2028", "the later state's heading, with its date where that matters"),
    aspects: items(
      ["name", "before", "after", "change"],
      [
        {
          name: "Dispatch",
          before: "Branch planners assign jobs overnight",
          after: "One system assigns jobs as calls arrive",
          change: "",
        },
        {
          name: "First visits",
          before: "61% of jobs close on the first visit",
          after: "85% close on the first visit",
          change: "+24 pts",
        },
        {
          name: "Van stock",
          before: "Each van holds $11k of parts",
          after: "Each van holds $9k, set by demand",
          change: "−18%",
        },
        {
          name: "Jobs a day",
          before: "Each van runs 4.1 jobs, 38% driving",
          after: "Each van runs 5.6 jobs, 24% driving",
          change: "+1.5",
        },
      ],
      { min: 2, max: 5 },
    ),
  },
  variants: [],
  build: ({ before, after, aspects }, kit) => {
    const names = aspects.map(({ name }) => name.trim())
    const twice = names.find((name, at) => names.indexOf(name) !== at)
    if (twice !== undefined)
      throw new BlockPropertyError(
        "aspects",
        `before-and-after: two aspects are named "${twice}". Name each aspect of the change once.`,
      )
    const blank = names.findIndex((name) => name === "")
    if (blank >= 0)
      throw new BlockPropertyError(
        "aspects",
        `before-and-after: aspect ${String(blank + 1)} has no name. Name the aspect the row compares.`,
      )
    return {
      type: "frame",
      name: "Before and after",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: stacked("{gap.group}"),
      },
      children: [
        kit.part(
          "header-row",
          { name: "Header" },
          {
            sizing: { w: "fill", h: "hug" },
            layout: { ...paired, padding: { ...flat, b: "{space.150}" } },
            children: [headingOf(kit, "Before", before), headingOf(kit, "After", after)],
          },
        ),
        {
          type: "frame",
          name: "Rows",
          props: { sizing: { w: "fill", h: "hug" }, layout: stacked("{space.150}") },
          children: aspects.map((aspect) => rowOf(kit, aspect)),
        },
      ],
    }
  },
  fit: fitPairs,
})
