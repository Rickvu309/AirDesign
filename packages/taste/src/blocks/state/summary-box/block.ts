import { itemOrder, BlockPropertyError, filled, keysOf, list, counts } from "../../../block-props.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { none } from "../../../families/tables/table.js"
import { columnFrame, originBox } from "../../../block-tree.js"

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
      `two to five short points. ${split}`,
    ),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ title, points, marker }, kit) => {
    if (points.length < limit.fewest || points.length > limit.most)
      throw new BlockPropertyError("points", `summary-box: give two to five points. ${split}`)
    const long = points.findIndex((point) => point.trim().split(/\s+/u).length > limit.words)
    if (long >= 0)
      throw new BlockPropertyError("points", `summary-box: keep point ${String(long + 1)} to 20 words. ${split}`)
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
