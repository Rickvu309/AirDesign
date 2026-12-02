import { BlockPropertyError, items, keysOf, counts } from "../block-props.js"
import { defineBlock } from "./define-block.js"

const limits = counts({ notices: 2, lines: 12 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const split = "Use another disclaimer block on a dedicated slide if the required placement permits."

export const disclaimer = defineBlock({
  name: "disclaimer",
  need: "state",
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
  fit: ({ drawn }) => {
    const lines = drawn.children.reduce((total, section) => {
      return total + (section.children[1]?.text?.lines.length ?? 0)
    }, 0)
    if (lines > limits.lines)
      throw new BlockPropertyError("notices", `disclaimer: keep up to 12 notice lines. ${split}`)
  },
  build: ({ notices }, kit) => {
    if (notices.length > limits.notices)
      throw new BlockPropertyError("notices", `disclaimer: use up to two notices. ${split}`)
    if (notices.length === 0 || notices.some(({ heading, text }) => heading.trim() === "" || text.trim() === ""))
      throw new BlockPropertyError("notices", "disclaimer: give each notice a heading and its approved wording.")
    const keys = keysOf(notices.map(({ heading }) => heading))
    return {
      type: "frame",
      name: "Disclaimer",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.disclaimer.w}",
          h: "{layout.region.disclaimer.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.300}", padding: flat, align: "top-left" },
      },
      children: notices.map(({ heading, text }, index) => {
        const key = keys[index]!
        return kit.part(
          "rule",
          { name: `Notice: ${key}`, emphasis: "emphasised" },
          {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: "{space.100}", padding: { ...flat, t: "{space.150}" }, align: "top-left" },
            children: [
              kit.part("label", { name: `Notice heading: ${key}`, text: heading, size: "subheading" }),
              kit.part("note", { name: `Notice text: ${key}`, text }),
            ],
          },
        )
      }),
    }
  },
})
