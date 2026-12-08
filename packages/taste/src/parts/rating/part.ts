import { choice, emphasis, emphases, level, text } from "../../block-props.js"
import { type TemplateNode, gridFrame, originBox } from "../../block-tree.js"
import { definePart } from "../define-part.js"
import { wedge } from "../slice/part.js"

const quarters = [
  { name: "First quarter", row: 0, col: 1, flipH: true, flipV: false },
  { name: "Second quarter", row: 1, col: 1, flipH: true, flipV: true },
  { name: "Third quarter", row: 1, col: 0, flipH: false, flipV: true },
  { name: "Fourth quarter", row: 0, col: 0, flipH: false, flipV: false },
]

export const ratingLevels = quarters.length
export const ratingSizes = ["regular", "small"] as const

const whole = { row: 0, col: 0, rowSpan: 2, colSpan: 2 } as const
const half = { fr: 1 }

type RatingLook = {
  readonly weight: `{${string}}`
  readonly ink: `{${string}}`
  readonly faded: `{${string}}`
}

export function ratingGlyph(
  {
    name,
    level,
    side,
    emphasis,
  }: { name: string; level: number; side: `{${string}}` | number; emphasis: "default" | "emphasised" | "muted" },
  { weight, ink, faded }: RatingLook,
): TemplateNode {
  const paint = { kind: "solid", color: ink, ...(emphasis === "muted" ? { opacity: faded } : {}) } as const
  const filled: readonly TemplateNode[] =
    level === ratingLevels || (emphasis === "muted" && level > 0)
      ? [
          {
            type: "shape",
            name: level === ratingLevels ? "Disc" : "Wedge",
            props: {
              geometry:
                level === ratingLevels ? { kind: "ellipse" } : { kind: "path", d: wedge(0, level / ratingLevels, 0) },
              cell: whole,
              sizing: { w: "fill", h: "fill" },
              fills: [paint],
            },
          },
        ]
      : quarters.slice(0, level).map(({ name: quarter, row, col, flipH, flipV }) => ({
          type: "shape",
          name: quarter,
          props: {
            geometry: { kind: "preset", name: "pieWedge" },
            cell: { row, col },
            box: { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH, flipV },
            sizing: { w: "fill", h: "fill" },
            fills: [paint],
            strokes: [paint],
            stroke: { weight, align: "inside", dash: "solid" },
          },
        }))
  return gridFrame(
    name,
    { box: originBox(side, side), sizing: { w: "fixed", h: "fixed" }, columns: [half, half], rows: [half, half] },
    [
      ...filled,
      {
        type: "shape",
        name: "Ring",
        props: {
          geometry: { kind: "ellipse" },
          cell: whole,
          sizing: { w: "fill", h: "fill" },
          strokes: [paint],
          stroke: { weight, align: "inside", dash: "solid" },
        },
      },
    ],
  )
}

export const rating = definePart({
  name: "rating",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Rating"),
    level: level(ratingLevels, ratingLevels),
    size: choice(ratingSizes, "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    sizes: { regular: "{part.rating.size.regular}", small: "{part.rating.size.small}" },
    weight: "{part.rating.weight}",
    ink: "{part.rating.ink}",
    faded: "{part.rating.faded}",
  },
  build: ({ size, ...mark }, settings) => ratingGlyph({ ...mark, side: settings.sizes[size] }, settings),
})
