import { advise, itemOrder, type ListMarker, BlockPropertyError, names, text, counts } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { columnFrame, gridFrame, originBox } from "../../../tree/index.js"

const sideRules = counts({ most: 6 })
export const nothingFound = "None identified"

export const pointsOf = (words: string) =>
  words
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")

function side(kit: Kit, name: string, heading: string, points: readonly string[], marker: ListMarker) {
  return kit.part(
    "titled-box",
    { name, title: heading, size: "small" },
    {
      sizing: { w: "fill", h: "fill" },
      children: [
        kit.part("list-item", {
          name: `${name} points`,
          marker,
          text: points.length === 0 ? nothingFound : points.join("\n"),
          emphasis: points.length === 0 ? "muted" : "default",
          size: "small",
        }),
      ],
    },
  )
}

export const prosAndCons = defineBlock({
  name: "pros-and-cons",
  evidence: ["Options or tradeoffs explained in words"],
  purpose: "Weigh one choice.",
  guidance:
    'One subject, its points for on the left and against on the right, one point per line, at most six a side. Name the subject once: in subject, or in the slide title with subject set to "". Keep the headings a matched pair such as Advantages and Disadvantages. A side with no points reads None identified. Several options scored on shared criteria go to the options table; advice on what to do goes to do and don\'t.',
  layout: "grid",
  minimum: { w: "{sizing.prosAndCons.minimum.w}" },
  props: {
    subject: text(
      "Moving every service to one cloud provider",
      'the one subject both sides weigh, or "" when the slide title names it',
    ),
    headings: names(["Advantages", "Disadvantages"], { min: 2, max: 2 }),
    pros: text(
      "A $1.4M cut in yearly hosting cost\nOne security model to audit, not three\nAn 18% volume discount from year two\nFewer platform skills to hire",
      "the points for it, one per line",
    ),
    cons: text(
      "Nine months of migration and two release freezes\nNo rival bid to hold prices down\nTwo legacy systems to rework first",
      "the points against it, one per line",
    ),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ subject, headings, pros, cons, marker }, kit) => {
    const sides = { pros: pointsOf(pros), cons: pointsOf(cons) }
    if (sides.pros.length === 0 && sides.cons.length === 0)
      throw new BlockPropertyError("pros", "pros-and-cons: give at least one point, for or against.")
    for (const [key, points] of Object.entries(sides))
      if (points.length > sideRules.most)
        advise(
          key,
          "block-count",
          `${String(points.length)} points are more than the ${String(sideRules.most)} a side reads well with. Keep the points that decide it, and move the rest to a backup slide.`,
        )
    const [forHeading = "", againstHeading = ""] = headings
    const named = subject.trim()
    return columnFrame(
      "Pros and cons",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.related}" },
      [
        ...(named === "" ? [] : [kit.part("header", { name: "Subject", text: named })]),
        gridFrame(
          "Sides",
          { sizing: { w: "fill", h: "hug" }, columns: [{ fr: 1 }, { fr: 1 }], rows: ["hug"], gap: "{space.400}" },
          [side(kit, "For", forHeading, sides.pros, marker), side(kit, "Against", againstHeading, sides.cons, marker)],
        ),
      ],
    )
  },
})
