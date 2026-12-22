import { itemOrder, advise, BlockPropertyError, filled, list, text, keysOf, counts } from "../../../tree/index.js"
import { type Child, columnFrame, noPadding, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ reasons: 5, words: 20 })
const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `recommendation: ${note}`)
}

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length

function checkStatement(statement: string): string {
  const said = statement.trim()
  if (said === "") refuse("statement", 'say what to do in one sentence, such as "Close the Leeds plant by June"')
  if (said.includes("\n") || /[.!?]["')\]]?\s+\p{Lu}/u.test(said))
    advise(
      "statement",
      "block-form",
      "this reads as more than one recommendation, and the block reads best with one. Give each its own block, or list them in a numbered list block.",
    )
  if (wordsIn(said) > rules.words)
    advise(
      "statement",
      "block-words",
      `the recommendation has ${String(wordsIn(said))} words, and one reads best at ${String(rules.words)} or fewer. Cut it to who acts, the action and its purpose.`,
    )
  return said
}

function checkReasons(reasons: readonly string[]): readonly string[] {
  if (reasons.length === 0)
    refuse(
      "reasons",
      "a recommendation without reasons is a statement: use the statement block, or give two to four reasons",
    )
  if (reasons.length > rules.reasons)
    advise(
      "reasons",
      "block-count",
      `${String(reasons.length)} reasons are more than the ${String(rules.reasons)} a recommendation reads well with. Merge some, or move detail to a backup slide.`,
    )
  reasons.forEach((reason, at) => {
    if (wordsIn(reason) > rules.words)
      advise(
        `reasons.${String(at)}`,
        "block-words",
        `reason ${String(at + 1)} has ${String(wordsIn(reason))} words, and one reads best at ${String(rules.words)} or fewer. Keep the point and move the detail to a backup slide.`,
      )
  })
  return reasons.map((reason) => reason.trim())
}

export const recommendation = defineBlock({
  name: "recommendation",
  evidence: ["A proposed decision and its reasons"],
  purpose: "Ask for a decision, with the reasons for it.",
  guidance:
    "Say what to do in one sentence of 6 to 20 words, then two to four reasons that each support it. Add a short status, such as Decision needed by 14 March, only when a date or owner matters.",
  layout: "sequence",
  minimum: {
    beside: { w: "{sizing.recommendation.minimum.beside.w}" },
    beneath: { w: "{sizing.recommendation.minimum.beneath.w}" },
  },
  props: {
    title: filled("Recommendation"),
    statement: text("Consolidate our three regional warehouses into one Midlands hub by mid-2027"),
    status: text(""),
    heading: filled("Rationale"),
    reasons: list(
      filled(""),
      [
        "Saves $4.2M a year, 18% of logistics costs",
        "Pays back the $9.5M move in 27 months",
        "Keeps next-day delivery for 96% of customers",
      ],
      16,
    ),
    marker: itemOrder(),
  },
  variants: [],
  forms: ["beside", "beneath"],
  build: ({ title, statement, status, heading, reasons, marker }, kit, form) => {
    const said = checkStatement(statement)
    const why = checkReasons(reasons)
    const keys = keysOf(why)
    const decided: Child[] = [
      kit.part("header", { name: "Statement", text: said, size: "small" }),
      ...(status.trim() === "" ? [] : [kit.part("tag", { name: "Status", text: status.trim() })]),
    ]
    return {
      type: "frame",
      name: "Recommendation",
      props: {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        layout:
          form === "beside"
            ? { mode: "row", gap: "{space.1200}", padding: noPadding, align: "top-left" }
            : { mode: "column", gap: "{gap.section}", padding: noPadding, align: "top-left" },
      },
      children: [
        kit.part("titled-box", { name: "Box", title }, { children: decided }),
        columnFrame(
          "Rationale",
          {
            sizing: { w: "fill", h: "hug" },
            gap: "{gap.related}",
            padding: form === "beside" ? { ...noPadding, t: "{part.titled-box.strip}" } : noPadding,
          },
          [
            kit.part("header", { name: "Heading", text: heading, size: "small" }),
            ...why.map((reason, at) =>
              kit.part("list-item", { name: `Reason: ${keys[at]!}`, text: reason, marker, startAt: at + 1 }),
            ),
          ],
        ),
      ],
    }
  },
})
