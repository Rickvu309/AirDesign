import { BlockPropertyError, type Item, items, text, counts } from "../../../block-props.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { ratedRows } from "../../../families/tables/rated-rows.js"

const rules = counts({ most: 7, words: 20 })
const statuses = ["Not yet tested", "Testing", "Supported", "Rejected"] as const
const marks = { "Not yet tested": "neutral", Testing: "caution", Supported: "positive", Rejected: "negative" } as const
const undefinedTest = "Test to be defined"

type Hypothesis = Item<"hypothesis" | "test" | "status">

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length

const refuse = (note: string): never => {
  throw new BlockPropertyError("hypotheses", `hypothesis: ${note}`)
}

function statusOf(status: string, at: number): (typeof statuses)[number] {
  const said = status.trim()
  if (said === "") return "Not yet tested"
  const known = statuses.find((each) => each.toLowerCase() === said.toLowerCase())
  return known ?? refuse(`give hypothesis ${String(at + 1)} a status of Not yet tested, Testing, Supported or Rejected`)
}

function checked(hypotheses: readonly Hypothesis[]): readonly Hypothesis[] {
  if (hypotheses.length > rules.most)
    refuse(
      `test at most seven hypotheses on a slide, not ${String(hypotheses.length)}. Use issue-tree to break a question into hypotheses.`,
    )
  hypotheses.forEach(({ hypothesis }, at) => {
    const said = hypothesis.trim()
    if (said === "" || said.endsWith("?"))
      refuse(`state hypothesis ${String(at + 1)} as a claim that could turn out false, not a question or a topic`)
    if (wordsIn(said) > rules.words)
      refuse(
        `hypothesis ${String(at + 1)} runs past twenty words. Cut it to one claim, and split a hypothesis that joins two claims into two rows.`,
      )
  })
  return hypotheses
}

export const hypothesis = defineBlock({
  name: "hypothesis",
  evidence: ["Success measures or hypotheses under test"],
  purpose: "Show what is being tested and where each test stands.",
  guidance:
    'Give one to seven hypotheses, each one claim that could turn out false and would change what is done. Beside it say what would prove or disprove it, with the result that counts as proof; once tested, say what was found instead. Status is Not yet tested, Testing, Supported or Rejected; leave test "" and it reads Test to be defined.',
  layout: "grid",
  minimum: { w: "{sizing.hypothesis.minimum.w}" },
  props: {
    hypotheses: items(
      ["hypothesis", "test", "status"],
      [
        {
          hypothesis: "Same-day delivery raises basket size by at least 10% in our city stores",
          test: "Basket size rose 14% in the pilot and 3% in four matched stores over eight weeks",
          status: "Supported",
        },
        {
          hypothesis: "Customers pay €4.90 for delivery within two hours",
          test: "Test on 3,000 app orders in March. The claim holds if order volume falls by less than 15%.",
          status: "Not yet tested",
        },
        {
          hypothesis: "Closing two Lyon stores cuts group sales by less than 2%",
          test: "Group sales fell 3.4% after the two stores closed",
          status: "Rejected",
        },
      ],
      { min: 1, max: 12 },
    ),
    basis: text("", 'where the tests come from, or "" for none'),
  },
  variants: [],
  build: ({ hypotheses, basis }, kit) =>
    ratedRows(kit, {
      root: "Hypotheses",
      heads: ["Hypothesis", "Test or result", "Status"],
      columns: [
        { fr: "{layout.region.hypothesis.claimShare}" },
        { fr: "{layout.region.hypothesis.testShare}" },
        { fr: "{layout.region.hypothesis.statusShare}" },
      ],
      rows: checked(hypotheses).map(({ hypothesis: claim, test, status }, at) => {
        const rating = statusOf(status, at)
        return { claim, detail: test.trim() === "" ? undefinedTest : test, rating, mark: marks[rating] }
      }),
      role: "Hypothesis",
      notes: [{ name: "Basis", text: basis }],
      detailAlign: "start",
    }),
})
