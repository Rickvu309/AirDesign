import {
  advise,
  BlockPropertyError,
  choice,
  filled,
  items,
  keysOf,
  type Item,
  counts,
  quote,
} from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, none, ruledHeading, tableRow } from "../../../families/tables/index.js"

const limit = counts({ fewest: 2, single: 8, paired: 16, listed: 32, meaning: 20, expansion: 6 })
const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length
const split = "Split longer lists alphabetically across glossary blocks."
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
  return columnFrame(name, { sizing: { w: "fill", h: "hug" }, padding: none }, [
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
  ])
}

export const glossary = defineBlock({
  name: "glossary",
  evidence: ["Terms to introduce or a question that checks understanding"],
  purpose: "Give the meanings of the terms used in the deck.",
  guidance:
    "Give each preferred term and its meaning. The entries sort alphabetically. Include an abbreviation’s expansion in its meaning, and distinguish multiple senses in their term labels. Leave an unapproved meaning empty to mark it pending. The list reads best with up to eight short entries, and sets more in two columns. Use abbreviations for up to sixteen short expansions, or definition for a single term.",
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
  build: ({ title, entries, format }, kit) => {
    const terse = format === "abbreviations"
    if (entries.length === 0) throw new BlockPropertyError("entries", "glossary: give at least one term.")
    if (entries.some(({ term }) => term.trim() === ""))
      throw new BlockPropertyError("entries", "glossary: give every entry a term.")
    const [most, words] = terse ? [limit.paired, limit.expansion] : [limit.single, limit.meaning]
    if (entries.length < limit.fewest)
      advise(
        "entries",
        "block-count",
        "one term makes a thin glossary; it reads best with two or more. Use definition for one term.",
      )
    if (entries.length > most)
      advise(
        "entries",
        "block-count",
        `${String(entries.length)} ${terse ? "abbreviations" : "terms"} are more than the ${String(most)} a glossary reads well with. ${split}`,
      )
    entries.forEach(({ term, meaning }, at) => {
      if (wordsIn(meaning) > words)
        advise(
          `entries.${String(at)}.meaning`,
          "block-words",
          `the ${terse ? "expansion" : "meaning"} of ${quote(term.trim())} has ${String(wordsIn(meaning))} words, and one reads best at ${String(words)} or fewer. Cut it to what the term means here.`,
        )
    })
    const listed = entries
      .map(({ term, meaning }) => ({ term: term.trim(), meaning: meaning.trim() }))
      .sort((a, b) => alphabetical.compare(a.term, b.term))
    const keys = keysOf(listed.map(({ term }) => term))
    const paired = listed.length > limit.single
    const middle = paired ? Math.ceil(listed.length / 2) : listed.length
    return columnFrame(
      "Glossary",
      {
        box: originBox("{layout.region.glossary.w}", "{layout.region.glossary.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.group}",
        padding: none,
      },
      [
        kit.part("header", { name: "Title", text: title, size: "small", lastWords: "together" }),
        rowFrame("Entries", { sizing: { w: "fill", h: "hug" }, gap: "{gap.section}", padding: none }, [
          columnOf(kit, "First terms", listed.slice(0, middle), keys.slice(0, middle), terse),
          ...(paired ? [columnOf(kit, "Later terms", listed.slice(middle), keys.slice(middle), terse)] : []),
        ]),
      ],
    )
  },
  advice: split,
})
