import { columnFrame, drawBlock, originBox, type Child, type LayoutFrame } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { textLayer } from "../../parts/index.js"
import { posterSizes } from "./poster-marks.js"
import { drawSheet, isSheet, type Sheet } from "./zone-poster-bands.js"

type Line = { readonly text: string; readonly size: "heading" | "small" }
export type PosterMark = { readonly mark: "frame" | "step" | "route" | "line" | "words"; readonly words: string }

export function zonePosterPage(
  kit: Kit,
  name: string,
  lines: readonly Line[],
  given: readonly PosterMark[],
  refuse: (field: string, note: string) => never,
  drawing: (room: Kit) => Child | Sheet,
): LayoutFrame {
  const { page } = posterSizes(kit)
  const gap = kit.number("{space.300}")
  if (kit.number("{layout.slide.w}") < page.w)
    refuse("size", "the poster needs a wide slide (16:9). Switch the deck to wide, or use size slide and split it")
  const shown = lines.filter(({ text }) => text.trim() !== "")
  const notes = given.filter(({ mark }) => mark === "words")
  const styleOf = (size: Line["size"]) => (size === "heading" ? "heading" : "caption")
  const taken =
    shown.reduce((sum, { text, size }) => sum + Math.ceil(kit.labelSize(text, styleOf(size), page.w).h) + gap, 0) +
    notes.reduce((sum, { words }) => sum + Math.ceil(kit.labelSize(words, "caption", page.w).h) + gap, 0)
  const room: Kit = {
    ...kit,
    number: (reference) => (reference === "{sizing.zonePoster.h}" ? page.h - taken : kit.number(reference)),
  }
  const drawn = drawing(room)
  return columnFrame(
    name,
    {
      box: originBox(page.w, page.h),
      sizing: { w: "fixed", h: "fixed", minW: page.w, minH: page.h },
      gap,
      align: "top-left",
    },
    [
      ...shown.map(({ text, size }) => {
        const node = textLayer(
          {
            name: size === "heading" ? "Finding" : "Route policy",
            text,
            emphasis: size === "heading" ? "default" : "muted",
          },
          { style: styleOf(size) },
        )
        return drawBlock({
          ...node,
          props: { ...node.props, box: originBox(page.w, 0), sizing: { w: "fixed", h: "hug" } },
        })
      }),
      ...notes.map(({ words }, at) =>
        drawBlock(textLayer({ name: `Note ${String(at + 1)}`, text: words, emphasis: "muted" }, { style: "caption" })),
      ),
      isSheet(drawn) ? drawSheet(room, `${name} drawing`, drawn) : drawn,
    ],
  )
}
