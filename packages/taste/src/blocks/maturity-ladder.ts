import { BlockPropertyError, type Item, items, keysOf, text, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 3, most: 6, stepRows: 2 })

type Level = Item<"name" | "description" | "next">

const none = { t: 0, r: 0, b: 0, l: 0 } as const
const inset = { t: "{inset.text}", r: "{inset.text}", b: "{inset.text}", l: "{inset.text}" } as const
const toBeDefined = "To be defined"

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `maturity-ladder: ${note}`)
}

function placed(names: readonly string[], field: "current" | "target", given: string): number {
  if (given.trim() === "") return -1
  const at = names.indexOf(given.trim())
  if (at < 0) refuse(field, `${field} must be "" or one of ${names.map((name) => JSON.stringify(name)).join(", ")}`)
  return at
}

function checked(levels: readonly Level[], current: string, target: string) {
  if (levels.length < rules.fewest)
    refuse(
      "levels",
      `give at least ${String(rules.fewest)} levels; two levels are a current and a target state, so use before-and-after`,
    )
  if (levels.length > rules.most)
    refuse(
      "levels",
      `six levels is the cap; merge neighbouring levels, or move the descriptions to a table with one row per level`,
    )
  const names = levels.map(({ name }) => name.trim())
  names.forEach((name, at) => {
    if (name === "") refuse("levels", `name level ${String(at + 1)}`)
    if (names.indexOf(name) !== at) refuse("levels", `two levels are named "${name}"; give each level its own name`)
  })
  const top = levels.at(-1)!
  if (top.next.trim() !== "")
    refuse(
      "levels",
      `"${top.name}" is the top level, so nothing lies above it; leave its next empty and say what is true there in its description`,
    )
  const now = placed(names, "current", current)
  const aim = placed(names, "target", target)
  if (now >= 0 && aim >= 0 && aim <= now)
    refuse("target", `the target must be a level above the current level, "${names[now]!}"`)
  return { now, aim }
}

function standingOf(kit: Kit, key: string, at: number, { now, aim }: { readonly now: number; readonly aim: number }) {
  if (at === now) return [kit.part("tag", { name: `Standing: ${key}`, text: "Current", emphasis: "emphasised" })]
  if (at === aim) return [kit.part("tag", { name: `Standing: ${key}`, text: "Target", emphasis: "emphasised" })]
  return []
}

function step(
  kit: Kit,
  { name, description }: Level,
  key: string,
  at: number,
  count: number,
  marked: { readonly now: number; readonly aim: number },
): LayoutFrame {
  const focus = at === marked.now
  return {
    type: "frame",
    name: `Level: ${key}`,
    props: {
      sizing: { w: "fill", h: "fill" },
      cell: { row: count - 1 - at, col: at, rowSpan: rules.stepRows },
      layout: { mode: "grid", columns: [{ fr: 1 }], rows: [{ fr: 1 }], gap: 0, padding: none },
    },
    children: [
      kit.part("tier", { name: `Step: ${key}`, emphasis: "muted" }, { cell: { row: 0, col: 0 } }),
      ...(focus
        ? [kit.part("highlight", { name: `Focus: ${key}`, look: "ring", round: "none" }, { cell: { row: 0, col: 0 } })]
        : []),
      {
        type: "frame",
        name: `Says: ${key}`,
        props: {
          sizing: { w: "fill", h: "fill" },
          cell: { row: 0, col: 0 },
          layout: { mode: "column", gap: "{gap.related}", padding: inset, align: "center-left" },
        },
        children: [
          {
            type: "frame",
            name: `Head: ${key}`,
            props: {
              sizing: { w: "fill", h: "hug" },
              layout: { mode: "row", gap: "{gap.related}", padding: none, align: "center-left" },
            },
            children: [
              kit.part("marker-number", {
                name: `Number: ${key}`,
                number: at + 1,
                emphasis: focus ? "emphasised" : "default",
              }),
              kit.part("header", { name: `Name: ${key}`, text: name, size: "smaller" }),
            ],
          },
          kit.part("caption", {
            name: `Description: ${key}`,
            text: description.trim() === "" ? toBeDefined : description,
            size: "compact",
            ink: "inherit",
          }),
          ...standingOf(kit, key, at, marked),
        ],
      },
    ],
  }
}

function moveUp(kit: Kit, { next }: Level, key: string, at: number, count: number): readonly Child[] {
  if (at === count - 1) return []
  return [
    {
      type: "frame",
      name: `Rise: ${key}`,
      props: {
        sizing: { w: "fill", h: "fill" },
        cell: { row: 0, col: at, rowSpan: count - 1 - at },
        layout: { mode: "column", gap: 0, padding: none, align: "bottom-left" },
      },
      children: [
        kit.part("label", {
          name: `Next: ${key}`,
          text: `**To move up:** ${next.trim() === "" ? toBeDefined : next.trim()}`,
          size: "caption",
          emphasis: "muted",
        }),
      ],
    },
  ]
}

export const maturityLadder = defineBlock({
  name: "maturity-ladder",
  need: "explain",
  purpose: "Show numbered levels of capability rising from basic to advanced.",
  guidance:
    "List three to six levels from the most basic up, each named in the same form, with a description of what is true at that level and, in next, what it takes to reach the level above (the top level has no next). Set current to the level the subject is at today and target to the level it aims for; both are marked in words. Steps are equal, so no level looks bigger than it is. Use a pyramid when levels rank without building on each other, phases when the steps are time, and a stage gate when they need approvals.",
  layout: "sequence",
  minimum: { w: "{sizing.maturityLadder.minimum.w}", h: "{sizing.maturityLadder.minimum.h}" },
  props: {
    levels: items(
      ["name", "description", "next"],
      [
        {
          name: "Ad hoc",
          description: "Each team keeps its own spreadsheets",
          next: "name an owner for each data set",
        },
        {
          name: "Repeatable",
          description: "Owners update the key data sets monthly",
          next: "agree one definition per measure",
        },
        {
          name: "Defined",
          description: "Every report uses the same definitions",
          next: "automate the data quality checks",
        },
        { name: "Automated", description: "Checks flag bad data within a day", next: "" },
      ],
      { min: 2, max: 7 },
    ),
    current: text("Repeatable"),
    target: text("Defined"),
  },
  variants: [],
  build: ({ levels, current, target }, kit) => {
    const marked = checked(levels, current, target)
    const keys = keysOf(levels.map(({ name }) => name))
    const count = levels.length
    return {
      type: "frame",
      name: "Maturity ladder",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.body.w}",
          h: "{layout.region.body.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "grid",
          columns: levels.map(() => ({ fr: 1 })),
          rows: Array.from({ length: count - 1 + rules.stepRows }, () => ({ fr: 1 })),
          gap: "{space.200}",
          padding: none,
        },
      },
      children: levels.flatMap((level, at) => [
        ...moveUp(kit, level, keys[at]!, at, count),
        step(kit, level, keys[at]!, at, count, marked),
      ]),
    }
  },
})
