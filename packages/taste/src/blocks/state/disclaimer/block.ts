import { advise, BlockPropertyError, items, keysOf, counts } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { columnFrame, noPadding, originBox } from "../../../tree/index.js"

const limits = counts({ notices: 2, words: 110 })
const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length
const split = "Use another disclaimer block on a dedicated slide if the required placement permits."

export const disclaimer = defineBlock({
  name: "disclaimer",
  evidence: ["A source passage, citations or a required notice"],
  purpose: "Present a cautionary or legal notice with a clear scope.",
  guidance:
    "Give each distinct notice its own heading and approved wording. Name the material or period it covers and identify any document that contains additional risk factors. If the notice qualifies a specific claim, place it beside that claim at the same text size. Use up to two notices and 12 lines of notice text in total.",
  layout: "sequence",
  minimum: { w: "{sizing.disclaimer.minimum.w}", h: "{sizing.disclaimer.minimum.h}" },
  props: {
    notices: items(
      ["heading", "text"],
      [
        {
          heading: "Forward-looking statements",
          text: "This presentation’s 2027 warehouse openings and capacity estimates are forward-looking statements. Actual results may differ materially if permits are delayed, automation vendors miss delivery milestones or trained staff are unavailable. See the Risk Factors appendix to this presentation for additional factors.",
        },
        {
          heading: "Scope of operating-cost estimates",
          text: "The operating-cost estimates cover utilities, staffing and maintenance for the proposed warehouses. They exclude construction, land and financing costs. Use the capital budget in this presentation for the estimated costs of building and financing the warehouses.",
        },
      ],
      { min: 0, max: 99 },
    ),
  },
  variants: [],
  advice: split,
  build: ({ notices }, kit) => {
    if (notices.length === 0 || notices.some(({ heading, text }) => heading.trim() === "" || text.trim() === ""))
      throw new BlockPropertyError("notices", "disclaimer: give each notice a heading and its approved wording.")
    if (notices.length > limits.notices)
      advise(
        "notices",
        "block-count",
        `${String(notices.length)} notices are more than the ${String(limits.notices)} a slide reads well with. ${split}`,
      )
    const words = notices.reduce((total, { text }) => total + wordsIn(text), 0)
    if (words > limits.words)
      advise(
        "notices",
        "block-words",
        `the notices have ${String(words)} words in all, and they read best at ${String(limits.words)} or fewer. ${split}`,
      )
    const keys = keysOf(notices.map(({ heading }) => heading))
    return columnFrame(
      "Disclaimer",
      {
        box: originBox("{layout.region.disclaimer.w}", "{layout.region.disclaimer.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{space.300}",
      },
      notices.map(({ heading, text }, index) => {
        const key = keys[index]!
        return kit.part(
          "rule",
          { name: `Notice: ${key}`, emphasis: "emphasised" },
          {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "column",
              gap: "{space.100}",
              padding: { ...noPadding, t: "{space.150}" },
              align: "top-left",
            },
            children: [
              kit.part("label", { name: `Notice heading: ${key}`, text: heading, size: "subheading" }),
              kit.part("note", { name: `Notice text: ${key}`, text }),
            ],
          },
        )
      }),
    )
  },
})
