import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const levels = [0, 1, 2, 3, 4]
const padding = { t: 0, r: 0, b: 0, l: 0 }
const box = (w: number, h: number) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })

export function ratingSpecimens(kit: Kit): readonly PartSample[] {
  const small = kit.number("{part.rating.size.small}")
  const regular = kit.number("{part.rating.size.regular}")
  const large = 2 * regular - small
  const line = kit.labelSize("Ag", "caption").h
  const cases: readonly (Case & { readonly words?: string; readonly numbered?: boolean })[] = [
    { emphasis: "default" },
    { emphasis: "emphasised" },
    { emphasis: "muted" },
    { hard: "Long text", words: "Commercial operations and capacity review" },
    { hard: "Empty text", words: "" },
    { hard: "Number text", numbered: true },
  ]
  const label = (text: string) => kit.part("label", { text, size: "caption", fit: "hug" })
  const wrappedCaption = (text: string) => ({
    type: "frame",
    name: "Wrapped caption",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: 0, align: "top-left", padding: { ...padding, t: Math.round((large - line) / 2) } },
    },
    children: [kit.part("label", { text, size: "caption" })],
  })
  return cases.flatMap(({ hard, words, numbered, emphasis = "default" }) =>
    ["small", "regular", "regular"].map((size, column) => {
      const glyph = (level: number, treatment: string = emphasis) =>
        kit.part(
          "rating",
          { name: `Rating ${level} of 4`, level, size, emphasis: treatment },
          column === 2 ? { box: box(large, large) } : undefined,
        )
      const slot = (level: number, treatment?: string) => ({
        type: "frame",
        name: "Rating slot",
        props: {
          box: box(large, large),
          sizing: { w: "fixed", h: "fixed" },
          fills: [{ kind: "solid", color: "{color.surface.default}" }],
          layout: { mode: "column", gap: 0, align: "center-center", padding },
        },
        children: [glyph(level, treatment)],
      })
      const children =
        words === undefined
          ? levels.map((level) => ({
              type: "frame",
              name: `Score ${level}`,
              props: {
                box: box(80, 0),
                sizing: { w: "fixed", h: "hug" },
                layout: { mode: "column", gap: 8, align: "top-center", padding },
              },
              children: [
                slot(level, emphasis === "emphasised" && level !== 3 ? "muted" : emphasis),
                ...(numbered ? [label(String(level))] : []),
              ],
            }))
          : [slot(2), ...(words ? [wrappedCaption(words)] : [])]
      const node = {
        type: "frame",
        name: words === undefined ? "Rating scale" : "Rating with a caption",
        props: {
          box: box(words ? 424 : 0, 97),
          sizing: { w: words ? "fixed" : "hug", h: "fixed" },
          layout: { mode: "row", gap: words ? 16 : 0, align: "top-center", padding },
        },
        children,
      }
      return { hard, props: { size, emphasis }, node, column, empty: words === "" }
    }),
  )
}
