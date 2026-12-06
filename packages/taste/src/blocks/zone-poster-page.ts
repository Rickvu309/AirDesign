import { columnFrame, drawBlock, originBox, type Child, type LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { badge, place, posterSizes, posterText } from "./poster-marks.js"

type Line = { readonly text: string; readonly size: "heading" | "small" }
export type PosterMark = { readonly mark: "frame" | "step"; readonly words: string }

function keyRow(kit: Kit, marks: readonly PosterMark[], refuse: (field: string, note: string) => never): LayoutFrame {
  const { page, badgeSide, gap, inset, labelInset, iconSide, badgeColors } = posterSizes(kit)
  const swatch = { w: iconSide + badgeSide, h: iconSide }
  const stroke = { weight: "{stroke.hairline}", dash: "dash", align: "inside" } as const
  let x = 0
  const children = marks.flatMap(({ mark, words }, index): readonly Child[] => {
    const sample = mark === "step" ? badgeSide : swatch.w
    const text = Math.ceil(kit.labelSize(words, "caption").w) + labelInset
    const left = x
    x += sample + inset / 2 + text + gap
    return [
      mark === "step"
        ? badge(`Key mark ${String(index + 1)}`, 1, { x: left, y: 0, w: badgeSide, h: badgeSide }, badgeColors)
        : drawBlock({
            type: "shape",
            name: `Key mark ${String(index + 1)}`,
            props: {
              ...place({ x: left, y: (badgeSide - swatch.h) / 2, ...swatch }),
              geometry: { kind: "rect" },
              strokes: [{ kind: "solid", color: { var: "text2" } }],
              stroke,
            },
          }),
      posterText(`Key words ${String(index + 1)}`, words, {
        x: left + sample + inset / 2,
        y: 0,
        w: text,
        h: badgeSide,
      }),
    ]
  })
  if (x - gap > page.w) refuse("size", "the poster key is wider than the page: shorten its words")
  return {
    type: "frame",
    name: "Key",
    props: { ...place({ x: 0, y: 0, w: page.w, h: badgeSide }), layout: { mode: "none" } },
    children,
  }
}

export function zonePosterPage(
  kit: Kit,
  name: string,
  lines: readonly Line[],
  marks: readonly PosterMark[],
  refuse: (field: string, note: string) => never,
  drawing: (room: Kit) => Child,
  width?: number,
): LayoutFrame {
  const { page, gap, badgeSide } = posterSizes(kit)
  if (kit.number("{layout.slide.w}") < page.w)
    refuse("size", "the poster needs a wide slide (16:9). Switch the deck to wide, or use size slide and split it")
  const shown = lines.filter(({ text }) => text.trim() !== "")
  const taken =
    shown.reduce(
      (sum, { text, size }) =>
        sum + Math.ceil(kit.labelSize(text, size === "heading" ? "heading" : "label", page.w).h) + gap,
      0,
    ) +
    badgeSide +
    gap
  const room: Kit = {
    ...kit,
    number: (reference) =>
      reference === "{sizing.zonePoster.h}"
        ? page.h - taken
        : reference === "{sizing.zonePoster.w}" && width !== undefined
          ? Math.min(page.w, width)
          : kit.number(reference),
  }
  return columnFrame(
    name,
    {
      box: originBox(page.w, page.h),
      sizing: { w: "fixed", h: "fixed", minW: page.w, minH: page.h },
      gap,
      align: "top-center",
    },
    [
      ...shown.map(({ text, size }) =>
        kit.part(
          "label",
          { name: size === "heading" ? "Finding" : "Route policy", text, size, align: "center" },
          { box: originBox(page.w, 0), sizing: { w: "fixed", h: "hug" } },
        ),
      ),
      drawing(room),
      keyRow(kit, marks, refuse),
    ],
  )
}
