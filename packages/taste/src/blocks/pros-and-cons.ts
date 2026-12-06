import { itemOrder, type ListMarker, BlockPropertyError, names, text, counts } from "../block-props.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { columnFrame, gridFrame, noPadding, originBox } from "../block-tree.js"

const sideRules = counts({ most: 6 })
export const nothingFound = "None identified"

export const pointsOf = (words: string) =>
  words
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")

function side(
  kit: Kit,
  name: string,
  heading: string,
  points: readonly string[],
  marker: ListMarker,
  compact: boolean,
) {
  return kit.part(
    "titled-box",
    { name, title: heading, size: "small" },
    {
      sizing: { w: "fill", h: "fill" },
      children: [
        columnFrame(
          `${name} list`,
          {
            sizing: { w: "fill", h: "hug" },
            padding: compact ? noPadding : { ...noPadding, t: "{space.100}", b: "{space.050}" },
          },
          [
            kit.part("list-item", {
              name: `${name} points`,
              marker,
              text: points.length === 0 ? nothingFound : points.join("\n"),
              emphasis: points.length === 0 ? "muted" : "default",
              size: compact ? "small" : "regular",
            }),
          ],
        ),
      ],
    },
  )
}

export const prosAndCons = defineBlock({
  name: "pros-and-cons",
  need: "compare",
  purpose: "Weigh one choice.",
  guidance:
    'One subject, its points for on the left and against on the right, one point per line, at most six a side. Name the subject once: in subject, or in the slide title with subject set to "". Keep the headings a matched pair such as Advantages and Disadvantages. A side with no points reads None identified. Several options scored on shared criteria go to the options table; advice on what to do goes to do and don\'t.',
  layout: "grid",
  minimum: {
    regular: { w: "{sizing.prosAndCons.minimum.regular.w}" },
    compact: { w: "{sizing.prosAndCons.minimum.w}" },
  },
  forms: ["regular", "compact"],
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
  build: ({ subject, headings, pros, cons, marker }, kit, form) => {
    const sides = { pros: pointsOf(pros), cons: pointsOf(cons) }
    if (sides.pros.length === 0 && sides.cons.length === 0)
      throw new BlockPropertyError("pros", "pros-and-cons: give at least one point, for or against.")
    for (const [key, points] of Object.entries(sides))
      if (points.length > sideRules.most)
        throw new BlockPropertyError(
          key,
          `pros-and-cons: ${key} holds ${String(points.length)} points. Keep the ${String(sideRules.most)} that decide it and move the rest to a backup slide.`,
        )
    const [forHeading = "", againstHeading = ""] = headings
    const named = subject.trim()
    const compact = form === "compact"
    return columnFrame(
      "Pros and cons",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        gap: compact ? "{gap.related}" : "{space.500}",
      },
      [
        ...(named === "" ? [] : [kit.part("header", { name: "Subject", text: named })]),
        gridFrame(
          "Sides",
          { sizing: { w: "fill", h: "hug" }, columns: [{ fr: 1 }, { fr: 1 }], rows: ["hug"], gap: "{space.400}" },
          [
            side(kit, "For", forHeading, sides.pros, marker, compact),
            side(kit, "Against", againstHeading, sides.cons, marker, compact),
          ],
        ),
      ],
    )
  },
})
