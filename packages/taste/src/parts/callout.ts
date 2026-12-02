import { choice, emphases, filled, fraction, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { equationTerms } from "./equation.js"
import { footnoteNumber } from "./footnote.js"
import { leaderProps } from "./leader-line.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const unit = { kind: "linear", min: 0, max: 1 } as const
const point = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const
const middle = 1 / 2

export const callout = definePart({
  name: "callout",
  group: "annotation",
  tier: "compound",
  props: {
    ...leaderProps,
    name: text("Callout"),
    text: filled("Paints at once"),
    x: fraction(middle),
    y: fraction(middle),
    number: footnoteNumber,
    treatment: choice(["tag", "anchored", "line-note"], "tag"),
    title: text(""),
    terms: equationTerms,
  },
  variants: emphases,
  settings: { reach: "{part.callout.reach}" },
  build: ({ text: words, x, y, number, treatment, title, terms, ...leader }, { reach }, kit) => {
    const { name, emphasis } = leader
    if (treatment === "anchored") return kit.part("leader-line", leader)
    if (treatment === "line-note") return kit.part("footnote", { name, number, text: words, emphasis })
    if (title.trim() !== "")
      return kit.part(
        "panel",
        { name, title, density: "compact", emphasis },
        {
          children: [kit.part("equation", { name: "Error step", terms, size: "body" })],
        },
      )
    const rightward = x <= middle
    const up = 1 - y
    const band = Math.min(y, up)
    return {
      type: "frame",
      name,
      props: { sizing: { w: "fill", h: "fill" }, layout: { mode: "plot", x: unit, y: unit, padding: flat } },
      children: [
        {
          type: "frame",
          name: `${name} spot`,
          props: { box: point, sizing: { w: "fixed", h: "fixed" }, plot: { x, y: up } },
          children: [],
        },
        {
          type: "frame",
          name: `${name} room`,
          props: {
            plot: { x: rightward ? [x, 1] : [0, x], y: [up - band, up + band] },
            layout: {
              mode: "row",
              gap: 0,
              padding: rightward ? { ...flat, l: reach } : { ...flat, r: reach },
              align: rightward ? "center-left" : "center-right",
            },
          },
          children: [
            kit.part("tag", {
              name: `${name} tag`,
              text: words,
              emphasis: emphasis === "muted" ? "default" : "emphasised",
            }),
          ],
        },
        kit.part("leader-line", {
          name: `${name} leader`,
          from: `${name} spot`,
          to: `${name} tag`,
          fromSite: "c",
          toSite: rightward ? "l" : "r",
          start: "dot",
          emphasis: emphasis === "muted" ? "default" : "emphasised",
        }),
      ],
    }
  },
})
