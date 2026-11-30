import type { Props, Theme, TreeNode, Variables } from "@airdesign/doom"
import { BlockPropertyError, blockRules, text } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock, type Room } from "./definition.js"
import { laidOut } from "./laid-out.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const counts = blockRules({ points: 6 })
const none = "None identified"

const wordSizes = { regular: "regular", compact: "small" } as const

const groups = [
  { property: "strengths", title: "Strengths" },
  { property: "weaknesses", title: "Weaknesses" },
  { property: "opportunities", title: "Opportunities" },
  { property: "threats", title: "Threats" },
] as const

const pointsIn = (property: string, written: string): readonly string[] => {
  const lines = written
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
  if (lines.length > counts.points)
    throw new BlockPropertyError(
      property,
      `swot: ${property} has ${String(lines.length)} points and a group holds at most ${String(counts.points)}. Cut to the points that decide the position, or give ${property} its own slide and keep the four groups as the summary.`,
    )
  return lines
}

function fitBody(tree: TreeNode, theme: Theme, variables: Variables, room: Room) {
  const h = Number(variables["layout.region.body.h"])
  const props = tree.props as Props
  const drawn = laidOut({ ...tree, props: { ...props, box: { ...props.box, w: room.w ?? props.box.w } } }, theme, h)
  if (drawn === undefined || drawn.box.h <= h) return
  const origin = props.origin as { props: Readonly<Record<string, string>> }
  const pointsOf = (property: string) => pointsIn(property, origin.props[property]!).length
  const longest = groups
    .map(({ property }) => property)
    .reduce((most, each) => (pointsOf(each) > pointsOf(most) ? each : most))
  throw new BlockPropertyError(
    longest,
    `swot: these points need ${String(Math.ceil(drawn.box.h))} px and a slide's body holds ${String(Math.floor(h))} px, even in smaller words. Cut each group to the points that decide the position, or give ${longest} its own slide and keep the four groups as the summary.`,
  )
}

const groupProperty = (title: string, sample: string) =>
  text(sample, `${title.toLowerCase()}, one point a line, up to ${String(counts.points)}`)

export const swot = defineBlock({
  name: "swot",
  need: "explain",
  purpose: "State a position in four groups.",
  guidance:
    "The four groups are fixed. Strengths and weaknesses hold only what the subject controls, opportunities and threats only forces outside it, and what to do about them belongs in another block. Cut each group to the points that decide the position. Name the subject, or leave subject empty where the slide title names it. A group with nothing in it keeps its cell and reads None identified.",
  layout: "grid",
  minimum: { regular: blockRules({ w: 1248 }), compact: blockRules({ w: 960 }) },
  forms: ["regular", "compact"],
  props: {
    subject: text("Westport Haulage, FY26", 'the subject these groups are about, or "" where the slide title names it'),
    strengths: groupProperty("Strengths", "Lowest cost per mile\nOwn fleet of 240 trucks\nOn-time delivery at 92%"),
    weaknesses: groupProperty(
      "Weaknesses",
      "One client, 34% of sales\nNo tracking after pickup\nDriver turnover at 28%",
    ),
    opportunities: groupProperty(
      "Opportunities",
      "Port volume up 6% a year\nTwo rivals up for sale\nGrants for new trucks",
    ),
    threats: groupProperty("Threats", "Diesel up 18% this year\nA national rival nearby\nA 7,000-driver shortage"),
  },
  variants: [],
  build: (props, kit, form) => {
    const words = wordSizes[form]
    const cells = groups.map(({ property, title }): Child => {
      const lines = pointsIn(property, props[property])
      return kit.part(
        "titled-box",
        { name: title, title, size: words },
        {
          sizing: { w: "fill", h: "fill" },
          children: [
            lines.length === 0
              ? kit.part("caption", { name: `${title} none`, text: none, emphasis: "muted" })
              : kit.part("list-item", { name: `${title} points`, text: lines.join("\n"), size: words }),
          ],
        },
      )
    })
    return {
      type: "frame",
      name: "SWOT",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        ...(props.subject === "" ? [] : [kit.part("kicker", { name: "Subject", text: props.subject })]),
        {
          type: "frame",
          name: "Groups",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: [{ fr: 1 }, { fr: 1 }],
              rows: ["hug", "hug"],
              gap: "{space.200}",
              padding: flat,
            },
          },
          children: cells,
        },
      ],
    }
  },
  fit: fitBody,
})
