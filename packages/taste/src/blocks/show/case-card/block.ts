import { advise, BlockPropertyError, type Entry, filled, keysOf, records, text, counts } from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

export const caseCardRules = counts({ most: 2, mostWords: 23, listed: 6 })
const inset = { t: "{inset.card}", r: "{inset.card}", b: "{inset.card}", l: "{inset.card}" } as const
const figured = /\p{N}/u

type Case = {
  readonly client: string
  readonly did: string
  readonly figure: string
  readonly result: string
  readonly note: string
}

const refuse = (note: string): never => {
  throw new BlockPropertyError("cases", `case-card: ${note}`)
}

const counted = (words: string) => words.split(/\s+/).filter((word) => /\p{L}|\p{N}/u.test(word)).length

function casesOf(given: readonly Entry[]): readonly Case[] {
  if (given.length > caseCardRules.most)
    advise(
      "cases",
      "block-count",
      `${String(given.length)} cases are more than the ${String(caseCardRules.most)} that read well side by side. Put them in a table, or give each its own slide.`,
    )
  return given.map(({ client = "", did = "", figure = "", result = "", note = "" }, at) => {
    const n = String(at + 1)
    if (client.trim() === "")
      refuse(`name case ${n}'s client, or describe it by sector, region and size when it is confidential.`)
    if (figure.trim() === "") refuse(`give case ${n} its result as a figure, such as −38%.`)
    if (!figured.test(figure))
      advise(
        `cases.${String(at)}.figure`,
        "block-form",
        `case ${n}'s result has no number in it. Give a figure, such as −38%, or put the case in a customer quote.`,
      )
    if (result.trim() === "") refuse(`say what case ${n}'s figure measures, against what and over what period.`)
    if (counted(did) > caseCardRules.mostWords)
      advise(
        `cases.${String(at)}.did`,
        "block-words",
        `case ${n} says what was done in ${String(counted(did))} words, and it reads best at ${String(caseCardRules.mostWords)} or fewer. Cut it, and keep the rest for the presenter notes.`,
      )
    return { client: client.trim(), did: did.trim(), figure: figure.trim(), result: result.trim(), note: note.trim() }
  })
}

function caseOf(kit: Kit, shown: Case, key: string, at: number): Child {
  const name = `Case: ${key}`
  return kit.part(
    "card",
    { name, corners: "round" },
    {
      cell: { row: 0, col: at },
      sizing: { w: "fill", h: "fill" },
      layout: { mode: "column", gap: "{gap.group}", padding: inset, align: "top-left" },
      children: [
        columnFrame(`${name} work`, { sizing: { w: "fill", h: "fill" }, gap: "{gap.related}" }, [
          kit.part("header", { name: `${name} client`, text: shown.client, size: "smaller" }),
          ...(shown.did === "" ? [] : [kit.part("label", { name: `${name} did`, text: shown.did, size: "minor" })]),
        ]),
        columnFrame(`${name} result`, { sizing: { w: "fill", h: "hug" }, gap: "{space.100}" }, [
          kit.part("big-number", { name: `${name} figure`, text: shown.figure, emphasis: "emphasised" }),
          kit.part("label", { name: `${name} measure`, text: shown.result, size: "small" }),
          ...(shown.note === ""
            ? []
            : [kit.part("label", { name: `${name} note`, text: shown.note, size: "caption", emphasis: "muted" })]),
        ]),
      ],
    },
  )
}

export const caseCard = defineBlock({
  name: "case-card",
  evidence: ["Past work with measured results"],
  purpose: "Prove past work with client cases: the client, what was done and the result as a figure.",
  guidance: `Give one or two cases. Name each client, or describe it by sector, region and size when it is confidential ("A North Sea container terminal"). Say what was done in at most ${String(caseCardRules.mostWords)} words. Give the result as a short figure with its unit (−38%, 2.4x) and say in result what it measures, against what and over what period. Mark a pilot, an estimate or a projection in note, and use note for the evidence behind a result. Two cases take the same parts. For more cases use a table, or one slide per case.`,
  layout: "grid",
  minimum: ({ cases }) => ({
    w: cases.length > 1 ? "{sizing.caseCard.minimum.pair.w}" : "{sizing.caseCard.minimum.w}",
  }),
  props: {
    title: text("Two ports move trucks and boxes faster after our work", titleMeaning),
    cases: records(
      {
        client: filled("A North Sea container terminal"),
        did: text(""),
        figure: filled("−38%"),
        result: text(""),
        note: text(""),
      },
      [
        {
          client: "A North Sea container terminal, 2.1M boxes a year",
          did: "Moved gate bookings into the drivers’ app and cleared customs papers before trucks arrive.",
          figure: "−38%",
          result: "truck time per visit, six months on the year before",
          note: "Measured from gate logs over 41,000 truck visits",
        },
        {
          client: "A Baltic freight port, 900 ship calls a year",
          did: "Rebuilt the yard plan so straddle carriers no longer cross the quay road.",
          figure: "+24%",
          result: "boxes per crane hour, same berths before and after",
          note: "Pilot result on three of nine berths over four months",
        },
      ],
      { min: 1, max: caseCardRules.listed },
    ),
  },
  variants: [],
  build: ({ title, cases }, kit) => {
    const shown = casesOf(cases)
    const keys = keysOf(shown.map(({ client }) => client))
    return columnFrame(
      "Case card",
      {
        box: originBox(shown.length > 1 ? "{layout.region.body.w}" : "{layout.region.statement.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.group}",
      },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        gridFrame(
          "Cases",
          { sizing: { w: "fill", h: "hug" }, columns: shown.map(() => ({ fr: 1 })), rows: ["hug"], gap: "{space.500}" },
          shown.map((each, at) => caseOf(kit, each, keys[at]!, at)),
        ),
      ],
    )
  },
  advice: "Cut what was done to its essentials, or use a wider box.",
})
