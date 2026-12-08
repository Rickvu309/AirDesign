import { BlockPropertyError, type Item, items, text, counts } from "../../../block-props.js"
import { columnFrame, originBox } from "../../../block-tree.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { ratedRows } from "../../../families/tables/rated-rows.js"

const rules = counts({ fewest: 2, most: 8, words: 20 })
const levels = ["High", "Medium", "Low"] as const
const confidenceMarks = { High: "positive", Medium: "caution", Low: "negative" } as const

type Assumption = Item<"assumption" | "value" | "confidence">

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length

const refuse = (note: string): never => {
  throw new BlockPropertyError("assumptions", `assumptions: ${note}`)
}

function levelOf(confidence: string, at: number): (typeof levels)[number] {
  const said = confidence.trim().toLowerCase()
  return (
    levels.find((level) => level.toLowerCase() === said) ??
    refuse(`rate assumption ${String(at + 1)} on one scale: High, Medium or Low`)
  )
}

function checked(assumptions: readonly Assumption[]): readonly Assumption[] {
  if (assumptions.length < rules.fewest || assumptions.length > rules.most)
    refuse(
      `give two to eight assumptions, not ${String(assumptions.length)}. ${assumptions.length < rules.fewest ? "One assumption belongs in a callout-box beside the result it qualifies." : "Keep the eight that move the result most and move the full list to an appendix table."}`,
    )
  assumptions.forEach(({ assumption }, at) => {
    if (assumption.trim() === "") refuse(`state assumption ${String(at + 1)}`)
    if (wordsIn(assumption) > rules.words)
      refuse(
        `assumption ${String(at + 1)} runs past twenty words. Cut it to the claim and its value; move the reasoning to the speaker notes.`,
      )
  })
  return assumptions
}

export const assumptions = defineBlock({
  name: "assumptions",
  evidence: ["Assumptions or a caveat that qualifies the decision"],
  purpose: "Show what the analysis rests on.",
  guidance:
    'Give two to eight assumptions, each one short statement of what is taken as true, its value with the unit where it is a number, and a confidence of High, Medium or Low. Leave a value "" where the assumption has no number. Say what each level means in key, and who set the assumptions and from what in basis.',
  layout: "grid",
  minimum: { w: "{sizing.assumptions.minimum.w}" },
  props: {
    assumptions: items(
      ["assumption", "value", "confidence"],
      [
        { assumption: "Online orders grow at this year's rate", value: "25% a year", confidence: "Medium" },
        { assumption: "Delivery baskets keep their value", value: "€62", confidence: "High" },
        { assumption: "Fitting out a store as a hub costs", value: "€1.2–1.5M", confidence: "Medium" },
        { assumption: "Shoppers move to delivery when a store shuts", value: "30%", confidence: "Low" },
        { assumption: "Leases end early without a penalty", value: "5 leases", confidence: "Low" },
      ],
      { min: 1, max: 24 },
    ),
    key: text(
      "Confidence: High, tested; Medium, partly tested; Low, untested",
      'a line saying what High, Medium and Low mean, or "" where the slide explains the scale',
    ),
    basis: text(
      "Set by Finance from FY26 actuals and the Lyon pilot",
      'who set the assumptions and from what, or "" where the slide\'s source line says it',
    ),
  },
  variants: [],
  build: ({ assumptions: given, key, basis }, kit) => {
    const table = ratedRows(kit, {
      root: "Assumptions",
      heads: ["Assumption", "Value", "Confidence"],
      columns: [
        { fr: "{layout.region.assumptions.claimShare}" },
        { fr: "{layout.region.assumptions.valueShare}" },
        { fr: "{layout.region.assumptions.levelShare}" },
      ],
      rows: checked(given).map(({ assumption, value, confidence }, at) => {
        const rating = levelOf(confidence, at)
        return { claim: assumption, detail: value, rating, mark: confidenceMarks[rating] }
      }),
      role: "Assumption",
      notes: [],
      detailAlign: "start",
    })
    const notes = [
      { name: "Key", text: key.trim() },
      { name: "Basis", text: basis.trim() },
    ].flatMap(({ name, text }) => (text === "" ? [] : [kit.part("caption", { name, text, size: "compact" })]))
    return {
      ...table,
      props: { ...table.props, box: originBox("{layout.region.assumptions.w}", 0) },
      children: [
        ...table.children,
        ...(notes.length === 0
          ? []
          : [columnFrame("Notes", { sizing: { w: "fill", h: "hug" }, gap: "{space.100}" }, notes)]),
      ],
    }
  },
})
