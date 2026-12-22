import {
  pastMost,
  advise,
  BlockPropertyError,
  type Item,
  items,
  keysOf,
  text,
  counts,
  quote,
} from "../../../tree/index.js"
import {
  type Child,
  type LayoutFrame,
  columnFrame,
  gridFrame,
  noPadding,
  originBox,
  rowFrame,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 3, most: 6, widest: 12, typical: 4, stepRows: 2 })

type Level = Item<"name" | "description" | "next">
const inset = { t: "{inset.text}", r: "{inset.text}", b: "{inset.text}", l: "{inset.text}" } as const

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
    advise(
      "levels",
      "block-count",
      `two levels are a current and a target state; a ladder reads best with ${String(rules.fewest)} to ${String(rules.most)}. Add the levels between, or use before-and-after.`,
    )
  if (levels.length > rules.widest)
    refuse(
      "levels",
      `${String(levels.length)} levels leave no room for words on a step; ${String(rules.widest)} is the most a ladder holds`,
    )
  pastMost("levels", levels.length, rules.most, {
    things: "levels",
    reads: "a ladder",
    fix: "Merge neighbouring levels, or move the descriptions to a table with one row per level.",
  })
  const names = levels.map(({ name }) => name.trim())
  names.forEach((name, at) => {
    if (name === "") refuse("levels", `name level ${String(at + 1)}`)
    if (names.indexOf(name) !== at)
      refuse("levels", `two levels are named ${quote(name)}; give each level its own name`)
  })
  const top = levels.at(-1)!
  if (top.next.trim() !== "")
    refuse(
      "levels",
      `${quote(top.name)} is the top level, so nothing lies above it; leave its next empty and say what is true there in its description`,
    )
  const now = placed(names, "current", current)
  const aim = placed(names, "target", target)
  if (now >= 0 && aim >= 0 && aim <= now)
    refuse("target", `the target must be a level above the current level, ${quote(names[now]!)}`)
  return { now, aim }
}

function standingOf(kit: Kit, key: string, at: number, { now, aim }: { readonly now: number; readonly aim: number }) {
  if (at === now) return [kit.part("tag", { name: `Standing: ${key}`, text: "Current", emphasis: "emphasised" })]
  if (at === aim)
    return [
      kit.part("tag", { name: `Standing: ${key}`, text: "**Target**", appearance: "inline", emphasis: "emphasised" }),
    ]
  return []
}

function step(
  kit: Kit,
  { name, description }: Level,
  key: string,
  at: number,
  count: number,
  marked: { readonly now: number; readonly aim: number },
  compact: boolean,
): LayoutFrame {
  const focus = at === marked.now
  return gridFrame(
    `Level: ${key}`,
    {
      sizing: { w: "fill", h: "fill" },
      cell: { row: count - 1 - at, col: at, rowSpan: rules.stepRows },
      columns: [{ fr: 1 }],
      rows: [{ fr: 1 }],
      padding: { ...noPadding, b: compact ? "{space.800}" : 0 },
    },
    [
      kit.part("tier", { name: `Step: ${key}`, emphasis: "muted" }, { cell: { row: 0, col: 0 } }),
      ...(focus
        ? [kit.part("highlight", { name: `Focus: ${key}`, look: "ring", round: "none" }, { cell: { row: 0, col: 0 } })]
        : []),
      columnFrame(
        `Says: ${key}`,
        { sizing: { w: "fill", h: "fill" }, cell: { row: 0, col: 0 }, gap: "{gap.related}", padding: inset },
        [
          rowFrame(`Head: ${key}`, { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}", align: "center-left" }, [
            kit.part("marker-number", {
              name: `Number: ${key}`,
              number: at + 1,
              emphasis: focus ? "emphasised" : "default",
            }),
            kit.part("header", { name: `Name: ${key}`, text: name, size: "smaller" }),
          ]),
          ...(description.trim() === ""
            ? []
            : [
                kit.part("caption", {
                  name: `Description: ${key}`,
                  text: description,
                  size: "compact",
                  ink: "inherit",
                }),
              ]),
          ...standingOf(kit, key, at, marked),
        ],
      ),
    ],
  )
}

function moveUp(kit: Kit, { next }: Level, key: string, at: number, count: number): readonly Child[] {
  if (at === count - 1 || next.trim() === "") return []
  return [
    columnFrame(
      `Rise: ${key}`,
      { sizing: { w: "fill", h: "fill" }, cell: { row: 0, col: at, rowSpan: count - 1 - at }, align: "bottom-left" },
      [
        kit.part("label", {
          name: `Next: ${key}`,
          text: `**To move up:** ${next.trim()}`,
          size: "caption",
          emphasis: "muted",
        }),
      ],
    ),
  ]
}

export const maturityLadder = defineBlock({
  name: "maturity-ladder",
  evidence: ["Programme inputs, activities and outcomes or levels of capability"],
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
      { min: rules.fewest, max: rules.most, deferMax: true, least: 2 },
    ),
    current: text("Repeatable"),
    target: text("Defined"),
  },
  variants: [],
  forms: ["compact", "regular"],
  fitWidth: true,
  build: ({ levels, current, target }, kit, form, width = kit.number("{layout.region.body.w}")) => {
    const marked = checked(levels, current, target)
    const keys = keysOf(levels.map(({ name }) => name))
    const count = levels.length
    const compact =
      form === "compact" && count <= rules.typical && width >= kit.number("{sizing.maturityLadder.compact.w}")
    return gridFrame(
      "Maturity ladder",
      {
        box: originBox("{layout.region.body.w}", "{layout.region.body.h}"),
        sizing: { w: "fixed", h: "fixed" },
        columns: levels.map(() => ({ fr: 1 })),
        rows: Array.from({ length: count - 1 + rules.stepRows }, () => ({ fr: 1 })),
        gap: "{space.200}",
      },
      levels.flatMap((level, at) => [
        ...moveUp(kit, level, keys[at]!, at, count),
        step(kit, level, keys[at]!, at, count, marked, compact),
      ]),
    )
  },
})
