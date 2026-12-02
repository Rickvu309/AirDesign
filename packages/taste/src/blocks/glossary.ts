import { BlockPropertyError, choice, filled, items, keysOf, type Item, counts } from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock, type Laid } from "./define-block.js"
import { gridOf, none, ruledHeading, tableRow } from "./table.js"

const limit = counts({ fewest: 2, single: 8, wrapped: 6, paired: 16, listed: 32, lines: 2 })
const split = "Split longer lists alphabetically across glossary blocks."
const refuse = (note: string): never => {
  throw new BlockPropertyError("entries", `glossary: ${note} ${split}`)
}

function fitEntries({ drawn }: Laid) {
  const columns = drawn.children[1]?.children ?? []
  for (const column of columns) {
    const entries = column.children.slice(1)
    const lengths = entries.map(({ children }) => Math.max(...children.map(({ text }) => text?.lines.length ?? 0)))
    if (lengths.some((lines) => lines > (columns.length > 1 ? 1 : limit.lines)))
      refuse(
        columns.length > 1 ? "Keep each abbreviation and its expansion on one line." : "Keep each entry to two lines.",
      )
    if (entries.length > limit.wrapped && lengths.some((lines) => lines > 1))
      refuse("Show up to six entries when any entry wraps.")
  }
}

const alphabetical = new Intl.Collator("en", { sensitivity: "base", numeric: true })

function columnOf(
  kit: Kit,
  name: string,
  entries: readonly Item<"term" | "meaning">[],
  keys: readonly string[],
  terse: boolean,
): LayoutFrame {
  const grid = gridOf(
    [{ fr: "{layout.region.glossary.termShare}" }, { fr: "{layout.region.glossary.meaningShare}" }],
    "{gap.related}",
    (kind) => ({
      t: kind === "head" ? 0 : terse ? "{space.100}" : "{space.200}",
      b: terse ? "{space.100}" : "{space.150}",
      l: 0,
      r: 0,
    }),
  )
  return {
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: 0, padding: none, align: "top-left" },
    },
    children: [
      ruledHeading(
        kit,
        "Header",
        [
          kit.part("cell", { name: "Term heading", text: "Term", role: "head" }),
          kit.part("cell", { name: "Definition heading", text: terse ? "Expansion" : "Definition", role: "head" }),
        ],
        grid("head"),
      ),
      ...entries.map(({ term, meaning }, index) => {
        const name = `Entry: ${keys[index]!}`
        const last = index === entries.length - 1
        return tableRow(
          kit,
          name,
          [
            kit.part("cell", { name: "Term", text: term, weight: "bold" }),
            kit.part("definition", { name: "Meaning", meaning, presentation: "table-cell" }),
          ],
          grid(last ? "last" : "body"),
          last ? "space" : "table-divider",
        )
      }),
    ],
  }
}

export const glossary = defineBlock({
  name: "glossary",
  need: "state",
  purpose: "Give the meanings of the terms used in the deck.",
  guidance:
    "Give each preferred term and its meaning. The entries sort alphabetically. Include an abbreviation’s expansion in its meaning, and distinguish multiple senses in their term labels. Leave an unapproved meaning empty to mark it pending. The list fits eight short entries or six two-line entries. Use abbreviations for up to sixteen short expansions in two columns, or definition for a single term.",
  layout: "grid",
  minimum: { w: "{sizing.glossary.minimum.w}", h: "{sizing.glossary.minimum.h}" },
  props: {
    title: filled("Delivery terms used in this review"),
    entries: items(
      ["term", "meaning"],
      [
        { term: "Arrival scan", meaning: "A gate scan that records the truck’s arrival." },
        { term: "Booking window", meaning: "The agreed period for a truck to arrive." },
        { term: "Cutoff time", meaning: "The deadline to include an order in a dispatch." },
        { term: "Delivery exception", meaning: "An event that prevents delivery as booked." },
        { term: "ETA", meaning: "Estimated time of arrival at the destination." },
        { term: "Grace period", meaning: "Extra time when an arrival still counts as on time." },
        { term: "Handoff", meaning: "A load transfer between carriers." },
        { term: "Missed slot", meaning: "An arrival after the window and grace period." },
      ],
      { min: 0, max: limit.listed },
      [],
      split,
    ),
    format: choice(["definitions", "abbreviations"], "definitions"),
  },
  variants: [],
  fit: fitEntries,
  build: ({ title, entries, format }, kit) => {
    const terse = format === "abbreviations"
    if (entries.length < limit.fewest)
      throw new BlockPropertyError("entries", "glossary: give two or more terms. Use definition for one term.")
    if (entries.length > (terse ? limit.paired : limit.single))
      refuse(terse ? "Show up to sixteen short abbreviations." : "Show up to eight short entries.")
    if (entries.some(({ term }) => term.trim() === "")) refuse("Give every entry a term.")
    const listed = entries
      .map(({ term, meaning }) => ({ term: term.trim(), meaning: meaning.trim() }))
      .sort((a, b) => alphabetical.compare(a.term, b.term))
    const keys = keysOf(listed.map(({ term }) => term))
    const paired = terse && listed.length > limit.single
    const middle = paired ? Math.ceil(listed.length / 2) : listed.length
    return {
      type: "frame",
      name: "Glossary",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.glossary.w}",
          h: "{layout.region.glossary.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: none, align: "top-left" },
      },
      children: [
        kit.part("header", { name: "Title", text: title, size: "small", lastWords: "together" }),
        {
          type: "frame",
          name: "Entries",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "row", gap: "{gap.section}", padding: none, align: "top-left" },
          },
          children: [
            columnOf(kit, "First terms", listed.slice(0, middle), keys.slice(0, middle), terse),
            ...(paired ? [columnOf(kit, "Later terms", listed.slice(middle), keys.slice(middle), terse)] : []),
          ],
        },
      ],
    }
  },
  advice: split,
})
