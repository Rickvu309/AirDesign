import { itemOrder, BlockPropertyError, filled, list, text, keysOf, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ reasons: 5, words: 20 })

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `recommendation: ${note}`)
}

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length

function checkStatement(statement: string): string {
  const said = statement.trim()
  if (said === "") refuse("statement", 'say what to do in one sentence, such as "Close the Leeds plant by June"')
  if (said.includes("\n") || /[.!?]["')\]]?\s+\p{Lu}/u.test(said))
    refuse(
      "statement",
      "one block holds one recommendation: give each its own block, or list them with the list block as a numbered recommendations overview",
    )
  if (wordsIn(said) > rules.words)
    refuse(
      "statement",
      `the recommendation runs to ${String(wordsIn(said))} words; cut it to ${String(rules.words)} or fewer: who acts, the action and its purpose`,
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
    refuse(
      "reasons",
      `give at most ${String(rules.reasons)} reasons, not ${String(reasons.length)}: merge reasons, or move detail to a backup slide`,
    )
  const long = reasons.find((reason) => wordsIn(reason) > rules.words)
  if (long !== undefined)
    refuse(
      "reasons",
      `"${long}" runs past ${String(rules.words)} words: keep the point and move the detail to a backup slide`,
    )
  return reasons.map((reason) => reason.trim())
}

export const recommendation = defineBlock({
  name: "recommendation",
  need: "state",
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
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout:
          form === "beside"
            ? { mode: "row", gap: "{space.1200}", padding: flat, align: "top-left" }
            : { mode: "column", gap: "{gap.section}", padding: flat, align: "top-left" },
      },
      children: [
        kit.part("titled-box", { name: "Box", title }, { children: decided }),
        {
          type: "frame",
          name: "Rationale",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "column",
              gap: "{gap.related}",
              padding: form === "beside" ? { ...flat, t: "{part.titled-box.strip}" } : flat,
              align: "top-left",
            },
          },
          children: [
            kit.part("header", { name: "Heading", text: heading, size: "small" }),
            ...why.map((reason, at) =>
              kit.part("list-item", { name: `Reason: ${keys[at]!}`, text: reason, marker, startAt: at + 1 }),
            ),
          ],
        },
      ],
    }
  },
})
