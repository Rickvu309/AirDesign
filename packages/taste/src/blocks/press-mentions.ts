import {
  BlockPropertyError,
  blockRules,
  type Entry,
  filled,
  keysOf,
  picture,
  records,
  text,
  counts,
} from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { joinLastWords } from "../last-words.js"
import { titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

export const pressRules = blockRules({
  ...counts({ fewest: 3, oneColumn: 4, most: 8, mostWords: 23 }),
  widest: 0.1,
  narrowest: 20,
  ...counts({ listed: 17 }),
})

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const opening = /^["'“‘«]/u

type Mention = { readonly publication: string; readonly line: string; readonly picture: string; readonly ratio: number }

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `press-mentions: ${note}`)
}

const counted = (words: string) => words.split(/\s+/).filter((word) => /\p{L}|\p{N}/u.test(word)).length

function mentionsOf(mentions: readonly Entry[]): readonly Mention[] {
  if (mentions.length < pressRules.fewest)
    refuse("mentions", "give three mentions or more. Quote one or two in the text, or use a customer quote.")
  if (mentions.length > pressRules.most)
    refuse(
      "mentions",
      `${String(mentions.length)} mentions are too many to read at a glance. Keep the ${String(pressRules.most)} that back the claim.`,
    )
  return mentions.map(({ publication = "", line = "", picture = "", ratio = "" }, at) => {
    const said = line.trim()
    if (counted(said) > pressRules.mostWords)
      refuse(
        `mentions.${String(at)}.line`,
        `mention ${String(at + 1)} runs to ${String(counted(said))} words. Cut it to the headline, or the sentence that makes the claim, with an ellipsis (…) for any gap.`,
      )
    const given = ratio.trim() === "" ? 1 : Number(ratio)
    if (!(given >= pressRules.widest && given <= pressRules.narrowest))
      refuse(
        `mentions.${String(at)}.ratio`,
        `give masthead ${String(at + 1)}'s ratio as its width over its height, such as 5.2.`,
      )
    return { publication: publication.trim(), line: said, picture, ratio: given }
  })
}

function mentionOf(kit: Kit, mention: Mention, key: string, at: number, columns: number): Child {
  const name = `Mention: ${key}`
  const said = opening.test(mention.line) ? mention.line : `“${mention.line}”`
  return {
    type: "frame",
    name,
    props: {
      cell: { row: Math.floor(at / columns), col: at % columns },
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "center-left" },
    },
    children: [
      kit.part("logo-tile", {
        name: `${name} masthead`,
        company: mention.publication,
        picture: mention.picture,
        ratio: mention.ratio,
        inset: "tight",
      }),
      kit.part("label", { name: `${name} line`, text: joinLastWords(said), size: "caption" }),
    ],
  }
}

export const pressMentions = defineBlock({
  name: "press-mentions",
  need: "show",
  purpose: "Show outside recognition as publication marks, each with the line it printed.",
  guidance: `Give three to ${String(pressRules.most)} mentions that back the claim in the title, each from a named publication or rater: its name, optionally the https address of its masthead with ratio, its width over its height, as text such as "5.2", and line, its own words: the headline as printed, a passage of at most ${String(pressRules.mostWords)} words with an ellipsis (…) for any gap, or the name of the award. Never reword a line. Lines print in quotation marks. When any mention is more than a year old, put the year in every line's publication name, such as "NPR, 2024". Four mentions or fewer sit in one column, more in two.`,
  layout: "grid",
  minimum: blockRules({ w: 1248 }),
  props: {
    title: text("Seven outlets called Artemis II a historic, record-breaking flight", titleMeaning),
    mentions: records(
      {
        publication: filled("NPR"),
        line: filled("Artemis II astronauts heading home after historic moon flyby"),
        picture: picture(),
        ratio: text(""),
      },
      [
        { publication: "NPR", line: "Artemis II astronauts heading home after historic moon flyby" },
        {
          publication: "Scientific American",
          line: "NASA’s Artemis II astronauts are officially farther from Earth than any human has gone before",
        },
        { publication: "Al Jazeera", line: "Artemis II breaks Apollo 13 record for farthest human travel from Earth" },
        {
          publication: "CBC News",
          line: "Artemis II crew breaks distance record, loops around the moon and heads for home",
        },
        { publication: "Astronomy", line: "Artemis 2 astronauts fly around moon — and farther than any human" },
        {
          publication: "CTV News",
          line: "Canada’s Hansen becomes first non-American astronaut sent on moon mission",
        },
        {
          publication: "Space.com",
          line: "Splashdown! Artemis 2 astronauts return to Earth after historic NASA mission to the moon",
        },
      ],
      { min: 1, max: pressRules.listed },
    ),
  },
  variants: [],
  build: ({ title, mentions }, kit) => {
    const shown = mentionsOf(mentions)
    const columns = shown.length <= pressRules.oneColumn ? 1 : 2
    const rows = Math.ceil(shown.length / columns)
    const keys = keysOf(shown.map(({ publication }) => publication))
    return {
      type: "frame",
      name: "Press mentions",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        {
          type: "frame",
          name: "Mentions",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: Array.from({ length: columns }, () => ({ fr: 1 })),
              rows: Array.from({ length: rows }, () => "hug" as const),
              gap: "{gap.group}",
              padding: flat,
            },
          },
          children: shown.map((mention, at) => mentionOf(kit, mention, keys[at]!, at, columns)),
        },
      ],
    }
  },
  advice: "Keep fewer mentions, or cut each line to its headline.",
})
