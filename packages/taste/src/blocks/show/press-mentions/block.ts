import {
  aspect,
  advise,
  BlockPropertyError,
  type Entry,
  filled,
  keysOf,
  picture,
  records,
  text,
  counts,
} from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const pressRules = counts({ fewest: 3, oneColumn: 4, most: 8, mostWords: 23, listed: 17 })
const pictureRatio = aspect(1)
type Mention = { readonly publication: string; readonly line: string; readonly picture: string; readonly ratio: number }

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `press-mentions: ${note}`)
}

const counted = (words: string) => words.split(/\s+/).filter((word) => /\p{L}|\p{N}/u.test(word)).length

function mentionsOf(mentions: readonly Entry[]): readonly Mention[] {
  if (mentions.length < pressRules.fewest)
    advise(
      "mentions",
      "block-count",
      `${String(mentions.length)} ${mentions.length === 1 ? "mention makes" : "mentions make"} thin coverage; the block reads best with three or more. Quote one or two in the text, or use a customer quote.`,
    )
  if (mentions.length > pressRules.most)
    advise(
      "mentions",
      "block-count",
      `${String(mentions.length)} mentions are more than the ${String(pressRules.most)} that read at a glance. Keep those that back the claim.`,
    )
  return mentions.map(({ publication = "", line = "", picture = "", ratio = "" }, at) => {
    const said = line.trim()
    if (counted(said) > pressRules.mostWords)
      advise(
        `mentions.${String(at)}.line`,
        "block-words",
        `mention ${String(at + 1)} has ${String(counted(said))} words, and a line reads best at ${String(pressRules.mostWords)} or fewer. Cut it to the headline, or the sentence that makes the claim, with an ellipsis (…) for any gap.`,
      )
    const given = ratio.trim() === "" ? pictureRatio.default : Number(ratio)
    if (!pictureRatio.accepts(given))
      refuse(
        `mentions.${String(at)}.ratio`,
        `give masthead ${String(at + 1)}'s ratio as its width over its height, such as 5.2.`,
      )
    return { publication: publication.trim(), line: said, picture, ratio: given }
  })
}

function mentionOf(kit: Kit, mention: Mention, key: string, at: number, columns: number): Child {
  const name = `Mention: ${key}`
  const masthead = `${name} masthead`
  const mastheadWidth = kit.number("{part.logo.large.w}") + kit.number("{space.400}")
  return rowFrame(
    name,
    {
      cell: { row: Math.floor(at / columns), col: at % columns },
      sizing: { w: "fill", h: "hug" },
      gap: "{gap.related}",
      align: "center-left",
    },
    [
      rowFrame(
        masthead,
        { sizing: { w: "hug", h: "hug" }, padding: { t: "{space.100}", r: 0, b: "{space.100}", l: 0 } },
        [
          kit.part(
            "logo",
            {
              name: `${masthead} logo`,
              company: mention.publication,
              picture: mention.picture,
              ratio: mention.ratio,
              align: "left",
            },
            { box: originBox(mastheadWidth, "{part.logo.size}") },
          ),
        ],
      ),
      kit.part("quote", {
        name: `${name} line`,
        words: mention.line,
        person: mention.publication,
        treatment: "excerpt",
      }),
    ],
  )
}

export const pressMentions = defineBlock({
  name: "press-mentions",
  evidence: ["Exact words from documents or press coverage"],
  purpose: "Show outside recognition as publication marks, each with the line it printed.",
  guidance: `Give three to ${String(pressRules.most)} mentions that back the claim in the title, each from a named publication or rater: its name, optionally the https address of its masthead with ratio, its width over its height, as text such as "5.2", and line, its own words: the headline as printed, a passage of at most ${String(pressRules.mostWords)} words with an ellipsis (…) for any gap, or the name of the award. Never reword a line. Lines print in quotation marks. When any mention is more than a year old, put the year in every line's publication name, such as "NPR, 2024". Four mentions or fewer sit in one column, more in two.`,
  layout: "grid",
  minimum: { w: "{sizing.pressMentions.minimum.w}" },
  props: {
    title: text("Seven outlets covered the Artemis II moon mission", titleMeaning),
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
        { publication: "Astronomy", line: "As it happened: Artemis 2 flies past Moon, sees a total eclipse" },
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
    return columnFrame(
      "Press mentions",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        gridFrame(
          "Mentions",
          {
            sizing: { w: "fill", h: "hug" },
            columns: Array.from({ length: columns }, () => ({ fr: 1 })),
            rows: Array.from({ length: rows }, () => "hug" as const),
            gap: "{space.200}",
          },
          shown.map((mention, at) => mentionOf(kit, mention, keys[at]!, at, columns)),
        ),
      ],
    )
  },
  advice: "Keep fewer mentions, or cut each line to its headline.",
})
