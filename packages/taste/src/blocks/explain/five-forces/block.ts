import { itemOrder, BlockPropertyError, choice, filled, text, counts } from "../../../block-props.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { columnFrame, gridFrame, type LayoutProps, originBox } from "../../../block-tree.js"

const singlePoint = { w: "{sizing.fiveForces.minimum.singlePoint.w}", h: "{sizing.fiveForces.minimum.singlePoint.h}" }
const twoPoints = { w: "{sizing.fiveForces.minimum.twoPoints.w}", h: "{sizing.fiveForces.minimum.twoPoints.h}" }
const limits = counts({ evidence: 2 })
const ratings = ["unassessed", "weak", "strong"] as const
const pressureRating = (sample: (typeof ratings)[number]) => ({
  ...choice(ratings, sample),
  type: "strong, weak, or unassessed. Decide strong or weak from the driver, or choose unassessed if it still needs assessment",
})
const advice =
  "On a 4:3 slide keep one point per force and move the rest to a supporting slide. Split several industries by industry or use a one-force evidence slide."

const forces = [
  { field: "entrants", rating: "entrantsRating", title: "Threat of new entrants", row: 0, col: 1, direction: "down" },
  { field: "suppliers", rating: "suppliersRating", title: "Supplier power", row: 1, col: 0, direction: "right" },
  { field: "rivalry", rating: "rivalryRating", title: "Industry rivalry", row: 1, col: 1 },
  { field: "buyers", rating: "buyersRating", title: "Buyer power", row: 1, col: 2, direction: "left" },
  {
    field: "substitutes",
    rating: "substitutesRating",
    title: "Threat of substitutes",
    row: 2,
    col: 1,
    direction: "up",
  },
] as const
const fill = { w: "fill", h: "fill" } as const
const share = { fr: 1 }
const cardLayout: LayoutProps["layout"] = {
  mode: "column",
  gap: "{part.node.panel.gap}",
  padding: { t: "{space.100}", r: "{space.300}", b: "{space.100}", l: "{space.300}" },
  align: "center-left",
}
const evidence = (sample: string) =>
  text(
    sample,
    "one short driver on the first line and optional supporting evidence on the second, or empty if unassessed",
  )
const linesOf = (written: string) =>
  written
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
const hasSecondPoint = (props: Readonly<Record<(typeof forces)[number]["field"], string>>) =>
  forces.some(({ field }) => linesOf(props[field]).length > 1)

export const fiveForces = defineBlock({
  name: "five-forces",
  evidence: ["A model and facts for each of its parts"],
  layout: "graph",
  purpose: "Show which competitive forces put the most pressure on one industry's profits.",
  guidance: `Scope the diagram to one industry and its geography or product boundary. Rate each force strong or weak and name its driver. Set strongest to single out one of the highest-rated forces. Clear the driver or choose unassessed for a force you still need to assess. Use a comparison if the point is just to compare two pressures. ${advice}`,
  minimum: (props) => (hasSecondPoint(props) ? twoPoints : singlePoint),
  advice,
  variants: [],
  props: {
    heading: filled("Buyers have the upper hand on short UK flights", "the conclusion about competitive pressure"),
    scope: filled(
      "Scheduled passenger airlines · UK domestic routes",
      `one industry's name and its geographic or product boundary. ${advice}`,
    ),
    entrants: evidence("Scarce airport slots"),
    entrantsRating: pressureRating("weak"),
    suppliers: evidence("Two aircraft makers"),
    suppliersRating: pressureRating("strong"),
    rivalry: evidence("Overlapping routes"),
    rivalryRating: pressureRating("strong"),
    buyers: evidence("Low switching costs"),
    buyersRating: pressureRating("strong"),
    substitutes: evidence("Few direct rail routes"),
    substitutesRating: pressureRating("weak"),
    strongest: choice(["", ...forces.map(({ field }) => field)], "buyers"),
    marker: itemOrder(),
  },
  build: (props, kit) => {
    const { marker } = props
    const assessments = forces.map((force) => {
      const points = linesOf(props[force.field])
      if (points.length > limits.evidence)
        throw new BlockPropertyError(
          force.field,
          `five-forces: keep at most ${limits.evidence} points per force. ${advice}`,
        )
      const rating = points.length === 0 ? "unassessed" : props[force.rating]
      return { ...force, points, rating }
    })
    const detailed = hasSecondPoint(props)
    const highest = Math.max(...assessments.map(({ rating }) => ratings.indexOf(rating)))
    const focus = assessments.find(
      ({ field, rating }) => field === props.strongest && ratings.indexOf(rating) === highest,
    )
    const isStrongest = ({ field, rating }: Pick<(typeof assessments)[number], "field" | "rating">) =>
      rating !== "unassessed" && ratings.indexOf(rating) === highest && (focus === undefined || focus.field === field)
    return columnFrame(
      "Five forces",
      {
        box: originBox("{layout.region.body.w}", "{layout.region.body.h}"),
        sizing: { w: "fixed", h: "fixed" },
        gap: "{gap.related}",
      },
      [
        kit.part("header", { name: "Heading", text: props.heading, size: "small" }),
        kit.part("caption", { name: "Scope", text: props.scope }),
        gridFrame(
          "Competitive pressures",
          {
            sizing: fill,
            columns: [share, share, share],
            rows: [share, share, share],
            gap: detailed ? "{gap.section}" : "{space.800}",
          },
          [
            ...assessments.map(({ field, title, row, col, rating, points }) => {
              const assessed = rating !== "unassessed"
              const strongest = isStrongest({ field, rating })
              const level = `${rating[0]?.toUpperCase()}${rating.slice(1)}`
              const ratingText = strongest ? `${level} (highest)` : level
              const word = strongest ? `**${ratingText}**` : ratingText
              const [driver, ...support] = points
              const titleHasRating = detailed && assessed
              const evidence = titleHasRating ? points : [`${word}: ${driver}`, ...support]
              const card = kit.part(
                "node",
                {
                  name: title,
                  text: titleHasRating ? `${title} · ${ratingText}` : title,
                  treatment: "panel",
                  emphasis: strongest ? "emphasised" : "default",
                },
                {
                  sizing: fill,
                  cell: { row, col },
                  children: [
                    assessed
                      ? kit.part("list-item", {
                          name: `${title} rating`,
                          marker,
                          text: evidence.join("\n"),
                          size: "caption",
                          spacing: "compact",
                        })
                      : kit.part("label", {
                          name: `${title} rating`,
                          text: "To be assessed",
                          size: "caption",
                          emphasis: "muted",
                        }),
                  ],
                },
              )
              return detailed ? card : { ...card, props: { ...card.props, layout: cardLayout } }
            }),
            ...assessments.flatMap((force) =>
              "direction" in force
                ? [
                    kit.part("arrow", {
                      name: `Pressure from ${force.title}`,
                      from: force.title,
                      to: "Industry rivalry",
                      direction: force.direction,
                      ends: "clear",
                      emphasis: isStrongest(force) ? "emphasised" : "default",
                    }),
                  ]
                : [],
            ),
          ],
        ),
      ],
    )
  },
})
