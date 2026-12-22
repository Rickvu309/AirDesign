import {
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
import { type Child, columnFrame, gridFrame, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceLine } from "../../../families/charts/index.js"

export const quoteWallRules = counts({ fewest: 3, most: 9, mostWords: 33, square: 4, columns: 3, rows: 3, listed: 12 })
type Voice = { readonly words: string; readonly person: string; readonly role: string; readonly picture: string }

const refuse = (note: string): never => {
  throw new BlockPropertyError("quotes", `quote-wall: ${note}`)
}

const counted = (words: string) => words.split(/\s+/).filter((word) => /\p{L}|\p{N}/u.test(word)).length

function voicesOf(quotes: readonly Entry[]): readonly Voice[] {
  if (quotes.length < quoteWallRules.fewest)
    advise(
      "quotes",
      "block-count",
      `${String(quotes.length)} quotes make a thin wall; it reads best with three or more. One or two voices go in a customer quote each.`,
    )
  if (quotes.length > quoteWallRules.most)
    advise(
      "quotes",
      "block-count",
      `${String(quotes.length)} quotes are more than the ${String(quoteWallRules.most)} a wall reads well with. Keep the strongest.`,
    )
  const voices = quotes.map(({ words = "", person = "", role = "", picture = "" }, at) => {
    const said = words.trim()
    const n = String(at + 1)
    if (person.trim() === "" && role.trim() === "")
      refuse(`name who said quote ${n}, as a person, a role or a group. An unattributed quote is not a voice.`)
    if (counted(said) > quoteWallRules.mostWords)
      advise(
        `quotes.${String(at)}.words`,
        "block-words",
        `quote ${n} has ${String(counted(said))} words, and a wall reads best at ${String(quoteWallRules.mostWords)} or fewer each. Cut it to the sentence that makes the point, with an ellipsis (…) for any gap.`,
      )
    if (picture !== "" && person.trim() === "")
      refuse(`a photo needs the name of the person quoted; quote ${n} has none.`)
    return { words: said, person: person.trim(), role: role.trim(), picture }
  })
  const pictured = voices.filter(({ picture }) => picture !== "").length
  if (pictured > 0 && pictured < voices.length)
    advise(
      "quotes",
      "block-form",
      "some quotes have a photo and some do not. Give every quote a photo of its speaker, or none.",
    )
  return voices
}

function card(kit: Kit, voice: Voice, key: string, at: number, columns: number): Child {
  const name = `Quote: ${key}`
  const quote = kit.part(
    "quote",
    {
      name: `${name} quote`,
      words: voice.words,
      person: voice.person,
      role: voice.role,
      size: "small",
      attribution: "label",
    },
    { sizing: { w: "fill", h: "fill" } },
  )
  const alignedQuote = {
    ...quote,
    children: (quote.children ?? []).map((child, index) =>
      index === 0 ? { ...child, props: { ...child.props, sizing: { w: "fill", h: "fill" } } } : child,
    ),
  } satisfies Child
  return kit.part(
    "card",
    { name, corners: "round" },
    {
      cell: { row: Math.floor(at / columns), col: at % columns },
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "row",
        gap: "{space.400}",
        padding: { t: "{inset.card}", r: "{inset.card}", b: "{inset.card}", l: "{inset.card}" },
        align: "top-left",
      },
      children:
        voice.picture === ""
          ? [alignedQuote]
          : [
              kit.part("avatar", { name: `${name} face`, person: voice.person, picture: voice.picture, size: "small" }),
              alignedQuote,
            ],
    },
  )
}

export const quoteWall = defineBlock({
  name: "quote-wall",
  evidence: ["One voice or corroborating remarks"],
  purpose: "Show that many people say the same thing, in short quotes with who said each.",
  guidance: `Give three to ${String(quoteWallRules.most)} quotes that all back the point the title makes: each the speaker's own words cut to the sentence that makes the point, at most ${String(quoteWallRules.mostWords)} words, with an ellipsis (…) for any gap. Attribute every quote the same way, by person and role, or by role or group alone ("Truck driver, 11 years at the terminal") when interviews were anonymous. Give picture for every quote or none, and only a real photo of the person quoted. Name the interviews in source, such as "Interviews with 24 drivers". For one voice use customer-quote.`,
  layout: "grid",
  minimum: { w: "{sizing.quoteWall.minimum.w}" },
  props: {
    title: text("Drivers lose their time at the gate, not under the cranes", titleMeaning),
    quotes: {
      ...records(
        {
          words: filled("The queue at the gate decides my whole day."),
          person: text(""),
          role: text(""),
          picture: picture(),
        },
        [
          {
            words: "I can be off the ship in ten minutes, then sit an hour at the gate waiting for papers.",
            role: "Truck driver for 11 years",
          },
          {
            words: "If I miss my gate window, I lose the second load of the day.",
            role: "Owner-driver, regional haulier",
          },
          {
            words: "Nobody tells us a box is held by customs. We find out at the barrier.",
            role: "Truck driver, shipping line contract",
          },
          {
            words: "We plan three trips a day per truck and make two, because of the time at the gate.",
            role: "Dispatcher, haulage firm",
          },
        ],
        { min: 1, max: quoteWallRules.listed },
      ),
      type: `up to ${String(quoteWallRules.listed)} quote records, ${String(quoteWallRules.fewest)} to ${String(quoteWallRules.most)} reading best. Put up to ${String(quoteWallRules.mostWords)} words in the words field and attribute each quote with person or role. Give a picture and a named person for every quote, or omit all pictures`,
    },
    source: text("", 'the interviews behind the quotes, or "" when the material names none'),
  },
  variants: [],
  build: ({ title, quotes, source }, kit) => {
    const voices = voicesOf(quotes)
    const columns =
      voices.length === quoteWallRules.square
        ? 2
        : Math.max(quoteWallRules.columns, Math.ceil(voices.length / quoteWallRules.rows))
    const rows = Math.ceil(voices.length / columns)
    const keys = keysOf(voices.map(({ person, role }) => person || role))
    return columnFrame(
      "Quote wall",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        gridFrame(
          "Quotes",
          {
            sizing: { w: "fill", h: "hug" },
            columns: Array.from({ length: columns }, () => ({ fr: 1 })),
            rows: Array.from({ length: rows }, () => "hug" as const),
            gap: "{gap.group}",
          },
          voices.map((voice, at) => card(kit, voice, keys[at]!, at, columns)),
        ),
        ...sourceLine(kit, source),
      ],
    )
  },
  advice: "Use fewer or shorter quotes, or a wider box.",
})
