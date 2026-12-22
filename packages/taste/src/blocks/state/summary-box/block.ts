import { itemOrder, advise, BlockPropertyError, filled, keysOf, list, counts } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { none } from "../../../families/tables/index.js"
import { columnFrame, originBox } from "../../../tree/index.js"

const limit = counts({ fewest: 2, most: 5, words: 20, listed: 16 })
const split = "Use takeaways for more findings or the-ask for a separate decision."

export const summaryBox = defineBlock({
  name: "summary-box",
  evidence: ["Findings and what they mean"],
  purpose: "Put the situation, the main finding and the ask in one box.",
  guidance:
    "Give a heading that states the main finding. Use two to five short points of up to 20 words each. Give the context, the evidence for the finding, and the action or decision sought. Combine context and evidence when there are two points. Put extended evidence on a separate slide.",
  layout: "grid",
  minimum: { w: "{sizing.summaryBox.minimum.w}", h: "{sizing.summaryBox.minimum.h}" },
  props: {
    title: filled("Approvals delay stock transfers"),
    points: list(
      filled(""),
      [
        "Stores now wait five days for stock transfers from the depot.",
        "Manager sign-off stalled 18 of the last 25 late transfers.",
        "We need approval to trial one approver per depot for two weeks.",
      ],
      limit.listed,
      `up to ${String(limit.listed)} short points, two to five reading best. ${split}`,
    ),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ title, points, marker }, kit) => {
    if (points.length === 0) throw new BlockPropertyError("points", "summary-box: give at least one point.")
    if (points.length < limit.fewest)
      advise(
        "points",
        "block-count",
        `one point makes a thin summary; it reads best with ${String(limit.fewest)} to ${String(limit.most)}. Add the evidence or the action sought, or use a statement block.`,
      )
    if (points.length > limit.most)
      advise(
        "points",
        "block-count",
        `${String(points.length)} points are more than the ${String(limit.most)} a summary reads well with. ${split}`,
      )
    points.forEach((point, at) => {
      const words = point.trim().split(/\s+/u).length
      if (words > limit.words)
        advise(
          `points.${String(at)}`,
          "block-words",
          `point ${String(at + 1)} has ${String(words)} words, and one reads best at ${String(limit.words)} or fewer. Keep the point and move the evidence to its own slide.`,
        )
    })
    const keys = keysOf(points)
    return columnFrame(
      "Summary box",
      {
        box: originBox("{layout.region.summary.w}", "{layout.region.summary.h}"),
        sizing: { w: "fixed", h: "hug" },
        padding: none,
      },
      [
        kit.part(
          "titled-box",
          { name: "Summary", title, size: "small" },
          {
            sizing: { w: "fill", h: "hug", maxW: "{layout.region.summaryContent.w}" },
            children: [
              ...points.map((text, at) =>
                kit.part("list-item", {
                  name: `Point: ${keys[at]!}`,
                  text,
                  size: "small",
                  lastWords: "together",
                  marker,
                  startAt: at + 1,
                }),
              ),
            ],
          },
        ),
      ],
    )
  },
  advice: split,
})
