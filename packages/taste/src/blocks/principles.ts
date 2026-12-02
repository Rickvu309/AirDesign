import {
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  choice,
  type Item,
  items,
  keysOf,
  counts,
} from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 2, most: 9, nameWords: 6, points: 3 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const

type Principle = Item<"name" | "explanation">

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length
const linesOf = (said: string) =>
  said
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")

const refuse = (note: string): never => {
  throw new BlockPropertyError("principles", `principles: ${note}`)
}

function checked(principles: readonly Principle[]): readonly Principle[] {
  if (principles.length < rules.fewest || principles.length > rules.most)
    refuse(
      `give two to nine principles, three to five by default, not ${String(principles.length)}. ${principles.length < rules.fewest ? "One rule is a statement block." : "Merge principles or split them by area across slides."}`,
    )
  principles.forEach(({ name, explanation }, at) => {
    const n = String(at + 1)
    if (name.trim() === "") refuse(`give principle ${n} a name`)
    if (wordsIn(name) > rules.nameWords)
      refuse(`principle ${n}'s name runs past six words. Cut it and move the rest into its explanation.`)
    if (explanation.trim() === "")
      refuse(
        `principle ${n} has no explanation. Say what it means in practice or why it matters; names alone are a list.`,
      )
    if (linesOf(explanation).length > rules.points)
      refuse(`principle ${n} has more than three points. Keep three short points at most, with no second level.`)
  })
  return principles
}

function meaningOf(kit: Kit, key: string, explanation: string, marker: ListMarker): Child {
  const lines = linesOf(explanation)
  return lines.length === 1
    ? kit.part("caption", { name: `Explanation: ${key}`, text: lines[0]!, ink: "inherit", lastWords: "together" })
    : kit.part("list-item", { name: `Explanation: ${key}`, text: lines.join("\n"), size: "small", marker })
}

const markerOf = (kit: Kit, key: string, at: number, marker: string): readonly Child[] =>
  marker === "number" ? [kit.part("marker-number", { name: `Number: ${key}`, number: at + 1, size: "large" })] : []

const nameOf = (kit: Kit, key: string, name: string) =>
  kit.part("header", { name: `Name: ${key}`, text: name.trim(), size: "smaller", lastWords: "together" })

const row = (
  name: string,
  children: readonly Child[],
  cell: { readonly row: number; readonly col: number },
): Child => ({
  type: "frame",
  name,
  props: {
    sizing: { w: "fill", h: "hug" },
    cell,
    layout: { mode: "row", gap: "{space.200}", padding: flat, align: "top-left" },
  },
  children,
})

const column = (
  name: string,
  children: readonly Child[],
  cell: { readonly row: number; readonly col: number },
): Child => ({
  type: "frame",
  name,
  props: {
    sizing: { w: "fill", h: "hug" },
    cell,
    layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
  },
  children,
})

export const principles = defineBlock({
  name: "principles",
  need: "state",
  purpose: "State the rules a plan follows.",
  guidance:
    "Give three to five principles, nine at most, numbered so people can cite one. Each name is six words or fewer, one idea, in the same grammatical form as the others, and takes a side someone could argue against. Each explanation says in one or two sentences what the principle means in practice or why it matters; up to three short points, one a line, may stand in for the sentences.",
  layout: "sequence",
  minimum: { w: "{sizing.principles.minimum.w}" },
  props: {
    principles: items(
      ["name", "explanation"],
      [
        {
          name: "Close a store before opening one",
          explanation:
            "Each new store is paid for by the savings from a store we close. Opening first and closing later is how we overspent in 2019, when six new sites ran for a year beside the stores they replaced.",
        },
        {
          name: "Put delivery ahead of floor space",
          explanation:
            "Where a site could take either, the money goes to delivery. Online orders grow 38% a year while store sales stay flat.",
        },
        {
          name: "Let managers set their own rotas",
          explanation:
            "Head office sets the hours each store must cover and the budget for them. Managers decide who works when, because they see their trade first.",
        },
        {
          name: "Pay bonuses on profit, not sales",
          explanation:
            "Bonuses follow store profit after rent and staff. Sales targets pushed managers to discount, which cost us 2 points of margin last year.",
        },
      ],
      { min: 1, max: 20 },
    ),
    marker: choice(["number", "plain"], "number"),
    itemMarker: itemOrder(),
  },
  variants: ["plain"],
  build: ({ principles: given, marker: numbering, itemMarker: marker }, kit) => {
    const keys = keysOf(checked(given).map(({ name }) => name))
    const rows = given.flatMap(({ name, explanation }, at): Child[] => {
      const key = keys[at]!
      return [
        row(`Principle: ${key}`, [...markerOf(kit, key, at, numbering), nameOf(kit, key, name)], { row: at, col: 0 }),
        column(`Meaning: ${key}`, [meaningOf(kit, key, explanation, marker)], { row: at, col: 1 }),
      ]
    })
    return {
      type: "frame",
      name: "Principles",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns: [{ fr: "{layout.region.principles.nameShare}" }, { fr: "{layout.region.principles.meaningShare}" }],
          rows: given.map(() => "hug" as const),
          gap: "{gap.section}",
          padding: flat,
        },
      },
      children: rows,
    }
  },
})
